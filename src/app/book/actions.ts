"use server";

import { redirect } from "next/navigation";
import { BookingError, bookingSchema, createHeldBooking } from "@/lib/booking";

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
