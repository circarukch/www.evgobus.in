"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { changeDate } from "@/lib/reschedule";
import { errorText } from "@/i18n";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { payFromWallet } from "@/lib/wallet";
import { applyMiles } from "@/lib/miles";
import { PassError, applyPass } from "@/lib/passes";
import { formatPaise } from "@/lib/money";
import { BookingError, cancelBooking, confirmPaidBooking, getBookingForCustomer } from "@/lib/booking";
import {
  createOrder,
  paymentsTestMode,
  publicKeyId,
  razorpayConfigured,
  verifyCheckoutSignature,
} from "@/lib/razorpay";
import { boardTimeFor } from "@/lib/ticket";
import { isValidDateString } from "@/lib/time";

export type StartPaymentResult =
  | { kind: "error"; message: string }
  | { kind: "confirmed" }
  | {
      kind: "razorpay";
      keyId: string;
      orderId: string;
      amount: number;
      pnr: string;
      phone: string;
      email: string | null;
      name: string;
    };

export async function startPayment(pnr: string, token: string): Promise<StartPaymentResult> {
  const booking = await getBookingForCustomer(pnr, token);
  if (!booking) return { kind: "error", message: await errorText("notFound") };
  if (booking.status === "CONFIRMED") return { kind: "confirmed" };
  if (booking.status !== "PENDING_PAYMENT" || !booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) {
    if (booking.status === "PENDING_PAYMENT") {
      await db.booking.update({ where: { id: booking.id }, data: { status: "EXPIRED" } });
      revalidatePath(`/booking/${booking.pnr}`);
    }
    return { kind: "error", message: await errorText("holdExpired") };
  }

  // Fully covered by a pass and/or miles: nothing to charge.
  if (booking.totalPaise === 0) {
    await confirmPaidBooking({ bookingId: booking.id, providerOrderId: null, providerPaymentId: null });
    revalidatePath(`/booking/${booking.pnr}`);
    return { kind: "confirmed" };
  }

  if (paymentsTestMode()) {
    const orderId = `test_order_${randomBytes(8).toString("hex")}`;
    await db.payment.create({
      data: { bookingId: booking.id, provider: "test", providerOrderId: orderId, amountPaise: booking.totalPaise },
    });
    await confirmPaidBooking({
      bookingId: booking.id,
      providerOrderId: orderId,
      providerPaymentId: `test_pay_${randomBytes(8).toString("hex")}`,
    });
    revalidatePath(`/booking/${booking.pnr}`);
    return { kind: "confirmed" };
  }

  if (!razorpayConfigured()) {
    return { kind: "error", message: await errorText("payNotSetUp") };
  }

  // Reuse an open order so retrying checkout doesn't create duplicates.
  let payment = booking.payments.find(
    (p) => p.status === "CREATED" && p.provider === "razorpay" && p.amountPaise === booking.totalPaise,
  );
  if (!payment) {
    const order = await createOrder(booking.totalPaise, booking.pnr, { pnr: booking.pnr, bookingId: booking.id });
    payment = await db.payment.create({
      data: { bookingId: booking.id, providerOrderId: order.id, amountPaise: booking.totalPaise },
    });
  }
  return {
    kind: "razorpay",
    keyId: publicKeyId(),
    orderId: payment.providerOrderId,
    amount: booking.totalPaise,
    pnr: booking.pnr,
    phone: booking.contactPhone,
    email: booking.contactEmail,
    name: booking.seats[0]?.passengerName ?? "",
  };
}

export async function verifyPayment(
  pnr: string,
  token: string,
  res: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
): Promise<{ ok: boolean; message?: string }> {
  const booking = await getBookingForCustomer(pnr, token);
  if (!booking) return { ok: false, message: await errorText("notFound") };
  const payment = booking.payments.find((p) => p.providerOrderId === res.razorpay_order_id);
  if (!payment || !verifyCheckoutSignature(res.razorpay_order_id, res.razorpay_payment_id, res.razorpay_signature)) {
    return {
      ok: false,
      message: await errorText("payUnverified"),
    };
  }
  const outcome = await confirmPaidBooking({
    bookingId: booking.id,
    providerOrderId: res.razorpay_order_id,
    providerPaymentId: res.razorpay_payment_id,
  });
  revalidatePath(`/booking/${booking.pnr}`);
  if (outcome === "refund") {
    return {
      ok: false,
      message: await errorText("seatsReleased"),
    };
  }
  return { ok: true };
}

export async function cancelBookingAction(pnr: string, token: string): Promise<{ ok: boolean; message: string }> {
  const booking = await getBookingForCustomer(pnr, token);
  if (!booking) return { ok: false, message: await errorText("notFound") };
  try {
    const { refundPaise } = await cancelBooking(booking.id, boardTimeFor(booking));
    revalidatePath(`/booking/${booking.pnr}`);
    return {
      ok: true,
      message:
        refundPaise > 0
          ? await errorText("cancelledRefund", { amount: formatPaise(refundPaise) })
          : await errorText("cancelledOnly"),
    };
  } catch (e) {
    if (e instanceof BookingError) return { ok: false, message: await errorText(e.code, e.vars) };
    console.error("cancel failed", e);
    return { ok: false, message: await errorText("generic") };
  }
}

export async function changeDateAction(form: FormData) {
  const pnr = String(form.get("pnr"));
  const token = String(form.get("t"));
  const booking = await getBookingForCustomer(pnr, token);
  if (!booking) return redirect("/manage");
  let target: string;
  try {
    const next = await changeDate(booking, String(form.get("scheduleId")), String(form.get("date")));
    target = `/booking/${next.pnr}?t=${next.accessToken}`;
  } catch (e) {
    const message = e instanceof BookingError ? await errorText(e.code, e.vars) : await errorText("generic");
    if (!(e instanceof BookingError)) console.error("changeDate failed", e);
    target = `/booking/${pnr}/change?${new URLSearchParams({ t: token, date: String(form.get("date")), error: message })}`;
  }
  redirect(target);
}

/** Keeps a round trip's return date on the ticket URL across the payment-step forms. */
function retParam(form: FormData) {
  const ret = String(form.get("ret") ?? "");
  return isValidDateString(ret) ? `&ret=${ret}` : "";
}

/** A travel agent pays for a held booking from their wallet. */
export async function payFromWalletAction(form: FormData) {
  const pnr = String(form.get("pnr") ?? "");
  const token = String(form.get("t") ?? "");
  const back = `/booking/${pnr}?t=${encodeURIComponent(token)}${retParam(form)}`;
  const user = await currentUser();
  const booking = await getBookingForCustomer(pnr, token);
  if (!booking || !user || user.role !== "AGENT" || !user.agentId || booking.agentId !== user.agentId) {
    redirect(back);
  }
  let error: string | null = null;
  try {
    const outcome = await payFromWallet(booking.id, user.agentId);
    if (outcome === "refund") error = await errorText("seatsReleased");
  } catch (e) {
    if (!(e instanceof BookingError)) throw e;
    error = await errorText(e.code, e.vars);
  }
  revalidatePath(`/booking/${pnr}`);
  redirect(error ? `${back}&walletError=${encodeURIComponent(error)}` : back);
}

/** The logged-in customer spends (or changes) EVGO Miles on a held booking. */
export async function applyMilesAction(form: FormData) {
  const pnr = String(form.get("pnr") ?? "");
  const token = String(form.get("t") ?? "");
  const back = `/booking/${pnr}?t=${encodeURIComponent(token)}${retParam(form)}`;
  const user = await currentUser();
  const booking = await getBookingForCustomer(pnr, token);
  if (booking && user && booking.userId === user.id) {
    const miles = form.get("remove") !== null ? 0 : Number(form.get("miles") ?? 0);
    try {
      await applyMiles(booking.id, user.id, Number.isFinite(miles) ? miles : 0);
    } catch (e) {
      console.error("[miles]", e);
    }
  }
  revalidatePath(`/booking/${pnr}`);
  redirect(back);
}

/** The logged-in customer puts a pass on a held booking, or takes it off. */
export async function applyPassAction(form: FormData) {
  const pnr = String(form.get("pnr") ?? "");
  const token = String(form.get("t") ?? "");
  let back = `/booking/${pnr}?t=${encodeURIComponent(token)}${retParam(form)}`;
  const user = await currentUser();
  const booking = await getBookingForCustomer(pnr, token);
  if (booking && user && booking.userId === user.id) {
    try {
      await applyPass(booking.id, user.id, form.get("remove") !== null ? null : String(form.get("passId") ?? ""));
    } catch (e) {
      if (!(e instanceof PassError)) throw e;
      back += `&passError=${encodeURIComponent(e.message)}`;
    }
  }
  revalidatePath(`/booking/${pnr}`);
  redirect(back);
}
