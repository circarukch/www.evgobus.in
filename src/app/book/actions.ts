"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { REF_COOKIE, attachReferral } from "@/lib/miles";
import { errorText, getLocale, type ErrorCode } from "@/i18n";
import { currentUser, normalisePhone } from "@/lib/auth";
import { BookingError, bookingSchema, createHeldBooking } from "@/lib/booking";
import { getTripContext } from "@/lib/trips";
import { joinWaitlist } from "@/lib/waitlist";
import { isValidDateString } from "@/lib/time";

export type BookState = { error?: string; fieldErrors?: Record<string, string> };

export async function createBookingAction(_prev: BookState, form: FormData): Promise<BookState> {
  const seats = form.getAll("seat").map(String);
  const parsed = bookingSchema.safeParse({
    scheduleId: form.get("scheduleId"),
    serviceDate: form.get("serviceDate"),
    from: form.get("from"),
    to: form.get("to"),
    phone: String(form.get("phone") ?? ""),
    email: String(form.get("email") ?? ""),
    flexi: form.get("flexi") === "on",
    locale: await getLocale(),
    passengers: seats.map((seat) => ({
      seat,
      name: form.get(`name_${seat}`),
      age: form.get(`age_${seat}`),
      gender: form.get(`gender_${seat}`),
    })),
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const [first, index, field] = issue.path;
      const key =
        first === "passengers" && typeof index === "number" && field
          ? `${String(field)}_${seats[index]}`
          : String(first);
      fieldErrors[key] ??= await errorText(issue.message as ErrorCode);
    }
    return { error: await errorText("checkFields"), fieldErrors };
  }

  let target: string;
  try {
    // A logged-in travel agent's bookings are sold on their account and paid from their wallet.
    const user = await currentUser();
    const agentId = user?.role === "AGENT" && user.agentId ? user.agentId : undefined;
    const booking = await createHeldBooking(parsed.data, { agentId });
    if (!agentId && booking.userId) {
      await attachReferral(booking.userId, (await cookies()).get(REF_COOKIE)?.value);
    }
    target = `/booking/${booking.pnr}?t=${booking.accessToken}`;
    // Round trip: the ticket page offers the return leg once this one is booked.
    const ret = String(form.get("ret") ?? "");
    if (isValidDateString(ret) && ret >= parsed.data.serviceDate) target += `&ret=${ret}`;
  } catch (e) {
    if (e instanceof BookingError) return { error: await errorText(e.code, e.vars) };
    console.error("createBooking failed", e);
    return { error: await errorText("holdFailed") };
  }
  redirect(target);
}

export async function joinWaitlistAction(
  _prev: { ok?: boolean; error?: string },
  form: FormData,
): Promise<{ ok?: boolean; error?: string }> {
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const seats = Number(form.get("seats") ?? 1);
  if (!phone) return { error: await errorText("phone") };
  if (!Number.isInteger(seats) || seats < 1 || seats > 6) return { error: await errorText("seatsRange") };
  const ctx = await getTripContext(
    String(form.get("scheduleId")),
    String(form.get("serviceDate")),
    String(form.get("from")),
    String(form.get("to")),
  );
  if (!ctx || !ctx.bookingOpen) return { error: await errorText("notTaking") };
  await joinWaitlist({
    scheduleId: ctx.schedule.id,
    serviceDate: ctx.serviceDate,
    fromSlug: ctx.board.slug,
    toSlug: ctx.drop.slug,
    fromSeq: ctx.board.sequence,
    toSeq: ctx.drop.sequence,
    phone,
    seats,
    locale: await getLocale(),
  });
  return { ok: true };
}
