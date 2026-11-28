"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";

export async function findBookingAction(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const pnr = String(form.get("pnr") ?? "")
    .trim()
    .toUpperCase();
  const phone = String(form.get("phone") ?? "")
    .replace(/\D/g, "")
    .slice(-10);
  if (!/^EV[A-Z0-9]{6}$/.test(pnr) || phone.length !== 10) {
    return { error: "Enter your 8-character PNR (it starts with EV) and the 10-digit mobile number used to book." };
  }
  const booking = await db.booking.findUnique({ where: { pnr } });
  if (!booking || booking.contactPhone !== phone) {
    // Same message either way, so the form can't be used to discover PNRs.
    return { error: "No booking matches that PNR and mobile number." };
  }
  redirect(`/booking/${booking.pnr}?t=${booking.accessToken}`);
}
