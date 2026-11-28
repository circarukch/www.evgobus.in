"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorText, type ErrorCode } from "@/i18n";
import { currentUser } from "@/lib/auth";
import { MAX_BULK_SEATS } from "@/lib/agent";
import { BookingError, bookingSchema, createHeldBooking, passengerSchema } from "@/lib/booking";
import { db } from "@/lib/db";
import { audit } from "@/lib/staff";
import { payFromWallet } from "@/lib/wallet";

export type BulkState = { error?: string; rowErrors?: Record<number, string> };

const bulkSchema = bookingSchema.extend({
  passengers: z.array(passengerSchema).min(1, "pickSeat").max(MAX_BULK_SEATS),
});

/** Book many seats under one PNR and pay from the agent's wallet in one go. */
export async function bulkBookAction(_prev: BulkState, form: FormData): Promise<BulkState> {
  const user = await currentUser();
  if (!user || user.role !== "AGENT" || !user.agentId) return { error: "Log in as an agent" };
  const agentId = user.agentId;

  let passengers: unknown;
  try {
    passengers = JSON.parse(String(form.get("passengers") ?? "[]"));
  } catch {
    return { error: "Passenger list could not be read. Try again." };
  }
  const parsed = bulkSchema.safeParse({
    scheduleId: form.get("scheduleId"),
    serviceDate: form.get("serviceDate"),
    from: form.get("from"),
    to: form.get("to"),
    phone: String(form.get("phone") ?? ""),
    email: String(form.get("email") ?? ""),
    flexi: false,
    locale: "en",
    passengers,
  });
  if (!parsed.success) {
    const rowErrors: Record<number, string> = {};
    let error = "Check the highlighted rows.";
    for (const issue of parsed.error.issues) {
      const [first, index, field] = issue.path;
      if (first === "passengers" && typeof index === "number") {
        rowErrors[index] ??= field === "gender" ? "Choose a gender." : await errorText(issue.message as ErrorCode);
      } else if (first === "phone") {
        error = "Enter a valid 10-digit mobile number for the group contact.";
      } else if (first === "passengers") {
        error = `Pick between 1 and ${MAX_BULK_SEATS} seats.`;
      } else {
        error = await errorText(issue.message as ErrorCode);
      }
    }
    return { error, rowErrors };
  }

  const groupName = String(form.get("groupName") ?? "")
    .trim()
    .slice(0, 80);
  let held;
  try {
    held = await createHeldBooking(parsed.data, { agentId, source: "agent-bulk", groupName });
    const outcome = await payFromWallet(held.id, agentId);
    if (outcome === "refund") {
      return {
        error: "Some seats were taken while booking. Nothing was charged; your wallet was refunded. Pick again.",
      };
    }
  } catch (e) {
    if (held)
      await db.booking.updateMany({
        where: { id: held.id, status: "PENDING_PAYMENT" },
        data: { status: "EXPIRED", holdExpiresAt: null },
      });
    if (e instanceof BookingError) return { error: await errorText(e.code, e.vars) };
    console.error("[agent bulk]", e);
    return { error: await errorText("holdFailed") };
  }
  await audit(user.id, "agent.bulkBook", "Booking", held.id, {
    pnr: held.pnr,
    seats: parsed.data.passengers.length,
    groupName,
  });
  revalidatePath("/agent", "layout");
  redirect(`/booking/${held.pnr}?t=${held.accessToken}`);
}
