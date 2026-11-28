"use server";

import { redirect } from "next/navigation";
import { normalisePhone } from "@/lib/auth";
import { BookingError, bookingSchema, createHeldBooking } from "@/lib/booking";
import { getTripContext } from "@/lib/trips";
import { joinWaitlist } from "@/lib/waitlist";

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
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Please check the highlighted details.", fieldErrors };
  }

  let target: string;
  try {
    const booking = await createHeldBooking(parsed.data);
    target = `/booking/${booking.pnr}?t=${booking.accessToken}`;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    console.error("createBooking failed", e);
    return { error: "Something went wrong while holding your seats. Please try again." };
  }
  redirect(target);
}

export async function joinWaitlistAction(
  _prev: { ok?: boolean; error?: string },
  form: FormData,
): Promise<{ ok?: boolean; error?: string }> {
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const seats = Number(form.get("seats") ?? 1);
  if (!phone) return { error: "Enter a 10-digit Indian mobile number." };
  if (!Number.isInteger(seats) || seats < 1 || seats > 6) return { error: "Choose 1 to 6 seats." };
  const ctx = await getTripContext(
    String(form.get("scheduleId")),
    String(form.get("serviceDate")),
    String(form.get("from")),
    String(form.get("to")),
  );
  if (!ctx || !ctx.bookingOpen) return { error: "This bus is no longer taking bookings." };
  await joinWaitlist({
    scheduleId: ctx.schedule.id,
    serviceDate: ctx.serviceDate,
    fromSlug: ctx.board.slug,
    toSlug: ctx.drop.slug,
    fromSeq: ctx.board.sequence,
    toSeq: ctx.drop.sequence,
    phone,
    seats,
  });
  return { ok: true };
}
