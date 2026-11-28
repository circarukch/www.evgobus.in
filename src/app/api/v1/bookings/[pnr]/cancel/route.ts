import { bookingJson, fail, ok, preflight, withAgent } from "@/lib/api";
import { cancelBooking } from "@/lib/booking";
import { db } from "@/lib/db";
import { boardingTime } from "@/lib/staff";

export const OPTIONS = preflight;

type Ctx = { params: Promise<{ pnr: string }> };

/**
 * Cancel by the standard policy (90% of fares 24h+ before boarding, 50% at
 * 6 to 24h, none after). The refund goes back to your wallet, less the
 * matching share of commission. Safe to repeat.
 */
export function POST(req: Request, { params }: Ctx) {
  return withAgent(req, async (agent) => {
    const { pnr } = await params;
    const b = await db.booking.findUnique({
      where: { pnr: pnr.toUpperCase() },
      include: { trip: { include: { schedule: { include: { route: { include: { stops: true } } } } } } },
    });
    if (!b || b.agentId !== agent.id) return fail(404, "notFound", "No booking with that PNR on your account.");
    if (b.status === "CANCELLED") return ok(await bookingJson(b.id));
    const boardAt = boardingTime(
      b.trip.serviceDate,
      b.trip.schedule.departMinutes,
      b.trip.schedule.route.stops,
      b.fromSeq,
    );
    await cancelBooking(b.id, boardAt, { reason: "cancelled by partner" });
    return ok(await bookingJson(b.id));
  });
}
