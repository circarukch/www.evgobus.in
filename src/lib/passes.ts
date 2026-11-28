import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { createOrder, paymentsTestMode, razorpayConfigured, refundPayment } from "@/lib/razorpay";
import { addDays, istDateString } from "@/lib/time";

/**
 * Passes. Commuter passes are prepaid ride packs (each ride covers one seat's
 * fare); student and senior passes take a percentage off one seat per booking
 * once staff have checked an ID.
 */

type Tx = Prisma.TransactionClient;

export class PassError extends Error {}

const today = () => new Date(`${istDateString()}T00:00:00Z`);

export async function buyPass(
  userId: string,
  productId: string,
  holder: { name: string; age: number | null; idNumber: string | null },
) {
  const product = await db.passProduct.findUnique({ where: { id: productId } });
  if (!product || !product.active) throw new PassError("That pass isn't on sale.");
  if (holder.name.trim().length < 2) throw new PassError("Enter the pass holder's name.");
  if (product.minAge || product.maxAge) {
    if (!holder.age) throw new PassError("Enter the pass holder's age.");
    if (product.minAge && holder.age < product.minAge)
      throw new PassError(`This pass is for ages ${product.minAge} and over.`);
    if (product.maxAge && holder.age > product.maxAge)
      throw new PassError(`This pass is for ages up to ${product.maxAge}.`);
  }
  if (product.needsVerification && !holder.idNumber) throw new PassError("Enter the ID card number we should check.");
  const pass = await db.userPass.create({
    data: {
      userId,
      productId,
      holderName: holder.name.trim(),
      holderAge: holder.age,
      idNumber: holder.idNumber?.trim() || null,
      pricePaise: product.pricePaise,
    },
  });
  if (product.pricePaise === 0) await markPassPaid(pass.id);
  return pass;
}

/** After payment: commuter passes start now; ID-checked passes wait for staff. */
export async function markPassPaid(userPassId: string) {
  const pass = await db.userPass.findUniqueOrThrow({ where: { id: userPassId }, include: { product: true } });
  if (pass.status !== "PENDING_PAYMENT") return pass;
  if (pass.product.needsVerification) {
    return db.userPass.update({ where: { id: userPassId }, data: { status: "PENDING_VERIFICATION" } });
  }
  return activate(userPassId);
}

async function activate(userPassId: string, reviewedById?: string) {
  const pass = await db.userPass.findUniqueOrThrow({ where: { id: userPassId }, include: { product: true } });
  const start = istDateString();
  return db.userPass.update({
    where: { id: userPassId },
    data: {
      status: "ACTIVE",
      startsAt: new Date(`${start}T00:00:00Z`),
      expiresAt: new Date(`${addDays(start, pass.product.validDays - 1)}T00:00:00Z`),
      ridesLeft: pass.product.rides,
      reviewedById,
    },
  });
}

export async function reviewPass(userPassId: string, staffId: string, approve: boolean, note: string) {
  const pass = await db.userPass.findUniqueOrThrow({ where: { id: userPassId }, include: { payments: true } });
  if (pass.status !== "PENDING_VERIFICATION") throw new PassError("This pass isn't waiting for a check.");
  if (approve) return activate(userPassId, staffId);
  // Rejected: give the money back.
  for (const p of pass.payments.filter((x) => x.status === "CAPTURED" && x.providerPaymentId)) {
    if (razorpayConfigured()) {
      const r = await refundPayment(p.providerPaymentId!, p.amountPaise, { reason: "pass ID not verified" });
      await db.payment.update({ where: { id: p.id }, data: { status: "REFUNDED", providerRefundId: r.id } });
    } else {
      await db.payment.update({ where: { id: p.id }, data: { status: "REFUNDED" } });
    }
  }
  return db.userPass.update({
    where: { id: userPassId },
    data: { status: "REJECTED", reviewNote: note || null, reviewedById: staffId },
  });
}

export type PassCheckout =
  | { kind: "done" }
  | { kind: "error"; message: string }
  | { kind: "razorpay"; keyId: string; orderId: string; amount: number; name: string };

/** Start paying for a pass. In test mode it's paid at once. */
export async function startPassPayment(userPassId: string, userId: string): Promise<PassCheckout> {
  const pass = await db.userPass.findUnique({ where: { id: userPassId }, include: { product: true, payments: true } });
  if (!pass || pass.userId !== userId) return { kind: "error", message: "Pass not found." };
  if (pass.status !== "PENDING_PAYMENT") return { kind: "done" };
  if (paymentsTestMode()) {
    const id = randomBytes(8).toString("hex");
    await db.payment.create({
      data: {
        userPassId,
        provider: "test",
        providerOrderId: `test_order_${id}`,
        providerPaymentId: `test_pay_${id}`,
        amountPaise: pass.pricePaise,
        status: "CAPTURED",
      },
    });
    await markPassPaid(userPassId);
    return { kind: "done" };
  }
  if (!razorpayConfigured()) return { kind: "error", message: "Online payment isn't set up yet." };
  let payment = pass.payments.find((p) => p.status === "CREATED" && p.amountPaise === pass.pricePaise);
  if (!payment) {
    const order = await createOrder(pass.pricePaise, `pass_${pass.id}`.slice(0, 40), { passId: pass.id });
    payment = await db.payment.create({
      data: { userPassId, providerOrderId: order.id, amountPaise: pass.pricePaise },
    });
  }
  const { publicKeyId } = await import("@/lib/razorpay");
  return {
    kind: "razorpay",
    keyId: publicKeyId(),
    orderId: payment.providerOrderId,
    amount: pass.pricePaise,
    name: pass.product.name,
  };
}

// ---------- Using a pass on a booking ----------

type BookingLite = { tripId: string; agentId: string | null; userId: string | null };

/** The customer's passes that can be used on a booking. */
export async function usablePasses(userId: string, booking: BookingLite) {
  const trip = await db.trip.findUniqueOrThrow({ where: { id: booking.tripId }, include: { schedule: true } });
  const passes = await db.userPass.findMany({
    where: {
      userId,
      status: "ACTIVE",
      startsAt: { lte: trip.serviceDate },
      expiresAt: { gte: trip.serviceDate },
    },
    include: { product: true },
    orderBy: { expiresAt: "asc" },
  });
  return passes.filter(
    (p) =>
      (!p.product.routeId || p.product.routeId === trip.schedule.routeId) &&
      (p.product.kind !== "COMMUTER" || (p.ridesLeft ?? 0) > 0),
  );
}

/** What a pass takes off: a whole seat for a commuter ride, else a share of one seat. */
export function passDiscount(product: { kind: string; discountBps: number | null }, seatFarePaise: number) {
  return product.kind === "COMMUTER"
    ? seatFarePaise
    : Math.floor((seatFarePaise * (product.discountBps ?? 0)) / 10_000);
}

async function undoPass(tx: Tx, booking: { id: string; userPassId: string | null; passDiscountPaise: number }) {
  if (!booking.userPassId) return;
  const pass = await tx.userPass.findUniqueOrThrow({ where: { id: booking.userPassId }, include: { product: true } });
  if (pass.product.kind === "COMMUTER") {
    await tx.userPass.update({ where: { id: pass.id }, data: { ridesLeft: { increment: 1 } } });
  }
  await tx.booking.update({
    where: { id: booking.id },
    data: { userPassId: null, passDiscountPaise: 0, totalPaise: { increment: booking.passDiscountPaise } },
  });
}

/** Put a pass on a held booking, or take it off (passId null). */
export async function applyPass(bookingId: string, userId: string, passId: string | null) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`;
    const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { seats: true } });
    if (b.userId !== userId || b.agentId) throw new PassError("Not your booking.");
    if (b.status !== "PENDING_PAYMENT" || !b.holdExpiresAt || b.holdExpiresAt <= new Date()) {
      throw new PassError("This booking is no longer waiting for payment.");
    }
    await undoPass(tx, b);
    if (passId) {
      const usable = await usablePasses(userId, b);
      const pass = usable.find((p) => p.id === passId);
      if (!pass) throw new PassError("That pass can't be used on this trip.");
      if (pass.product.kind === "COMMUTER") {
        const taken = await tx.userPass.updateMany({
          where: { id: pass.id, ridesLeft: { gt: 0 } },
          data: { ridesLeft: { decrement: 1 } },
        });
        if (!taken.count) throw new PassError("No rides left on that pass.");
      }
      const seatFare = Math.max(...b.seats.map((s) => s.farePaise));
      const fresh = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
      const discount = Math.min(passDiscount(pass.product, seatFare), fresh.totalPaise);
      await tx.booking.update({
        where: { id: bookingId },
        data: { userPassId: pass.id, passDiscountPaise: discount, totalPaise: { decrement: discount } },
      });
    }
    await tx.payment.updateMany({ where: { bookingId, status: "CREATED" }, data: { status: "FAILED" } });
  });
}

/** A cancelled or lapsed booking gives its commuter ride back (when any refund is due). */
export async function settlePassOnCancel(tx: Tx, bookingId: string, refundShare: number) {
  const b = await tx.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { userPass: { include: { product: true } } },
  });
  if (!b.userPass || refundShare <= 0) return;
  if (b.userPass.product.kind === "COMMUTER" && b.userPass.expiresAt && b.userPass.expiresAt >= today()) {
    await tx.userPass.update({ where: { id: b.userPass.id }, data: { ridesLeft: { increment: 1 } } });
  }
  // Detach so the ride can't be returned twice.
  await tx.booking.update({ where: { id: bookingId }, data: { userPassId: null } });
}

/** Lapsed holds give their pass rides back. Run when showing passes. */
export async function releaseLapsedPasses(userId: string) {
  const lapsed = await db.booking.findMany({
    where: {
      userId,
      userPassId: { not: null },
      OR: [{ status: "EXPIRED" }, { status: "PENDING_PAYMENT", holdExpiresAt: { lt: new Date() } }],
    },
    select: { id: true },
  });
  for (const { id } of lapsed) await db.$transaction((tx) => settlePassOnCancel(tx, id, 1));
}
