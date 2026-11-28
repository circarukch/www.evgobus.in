"use server";

import { revalidatePath } from "next/cache";
import { boardTicket, type ScanResult } from "@/lib/boarding";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/staff";

const CREW = ["CONDUCTOR", "OPERATOR", "ADMIN"] as const;

export async function scanAction(_prev: ScanResult | null, form: FormData): Promise<ScanResult> {
  const user = await requireStaff([...CREW], "/conductor");
  const tripId = String(form.get("tripId") ?? "");
  const result = await boardTicket(tripId, String(form.get("ticket") ?? ""), user.id);
  revalidatePath(`/conductor/${tripId}`);
  return result;
}

/** Tick or untick one passenger by hand. */
export async function toggleSeatAction(form: FormData) {
  const user = await requireStaff([...CREW], "/conductor");
  const seatId = String(form.get("seatId") ?? "");
  const seat = await db.bookingSeat.findUniqueOrThrow({ where: { id: seatId }, include: { booking: true } });
  if (seat.booking.status !== "CONFIRMED") return;
  await db.bookingSeat.update({
    where: { id: seatId },
    data: seat.boardedAt ? { boardedAt: null, boardedById: null } : { boardedAt: new Date(), boardedById: user.id },
  });
  revalidatePath(`/conductor/${seat.tripId}`);
}

/** Close boarding: the bus has left. */
export async function departAction(form: FormData) {
  await requireStaff([...CREW], "/conductor");
  const tripId = String(form.get("tripId") ?? "");
  await db.trip.update({ where: { id: tripId }, data: { status: "DEPARTED" } });
  revalidatePath(`/conductor/${tripId}`);
}
