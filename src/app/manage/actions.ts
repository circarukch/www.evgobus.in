"use server";

import { redirect } from "next/navigation";
import { errorText } from "@/i18n";
import { db } from "@/lib/db";

export async function findBookingAction(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const pnr = String(form.get("pnr") ?? "")
    .trim()
    .toUpperCase();
  const phone = String(form.get("phone") ?? "")
    .replace(/\D/g, "")
    .slice(-10);
  if (!/^EV[A-Z0-9]{6}$/.test(pnr) || phone.length !== 10) {
    return { error: await errorText("pnrFormat") };
  }
  const booking = await db.booking.findUnique({ where: { pnr } });
  if (!booking || booking.contactPhone !== phone) {
    // Same message either way, so the form can't be used to discover PNRs.
    return { error: await errorText("noMatch") };
  }
  redirect(`/booking/${booking.pnr}?t=${booking.accessToken}`);
}
