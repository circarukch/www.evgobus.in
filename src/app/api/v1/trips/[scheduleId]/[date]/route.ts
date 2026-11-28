import { fail, ok, preflight, withAgent } from "@/lib/api";
import { FLEXI_PAISE_PER_SEAT } from "@/lib/booking";
import { BOOKING_CUTOFF_MINUTES, MAX_SEATS_PER_BOOKING, getTripContext } from "@/lib/trips";

export const OPTIONS = preflight;

type Ctx = { params: Promise<{ scheduleId: string; date: string }> };

/** Seat map, free seats and fare for one departure between two stops (?from=stop-slug&to=stop-slug). */
export function GET(req: Request, { params }: Ctx) {
  return withAgent(req, async () => {
    const { scheduleId, date } = await params;
    const q = new URL(req.url).searchParams;
    const ctx = await getTripContext(scheduleId, date, q.get("from") ?? undefined, q.get("to") ?? undefined);
    if (!ctx) return fail(404, "busGone", "That bus doesn't run on that date between those stops.");
    return ok({
      scheduleId,
      date,
      route: ctx.routeName,
      bookingOpen: ctx.bookingOpen,
      cutoffMinutes: BOOKING_CUTOFF_MINUTES,
      maxSeats: MAX_SEATS_PER_BOOKING,
      board: { stop: ctx.board.slug, name: ctx.board.name, at: ctx.board.at.toISOString() },
      drop: { stop: ctx.drop.slug, name: ctx.drop.name, at: ctx.drop.at.toISOString() },
      boardingPoints: ctx.boardOptions.map((s) => ({
        stop: s.slug,
        name: s.name,
        city: s.city,
        at: s.at.toISOString(),
      })),
      droppingPoints: ctx.dropOptions.map((s) => ({
        stop: s.slug,
        name: s.name,
        city: s.city,
        at: s.at.toISOString(),
      })),
      farePaise: ctx.farePaise,
      flexiPaisePerSeat: FLEXI_PAISE_PER_SEAT,
      seatMap: ctx.seatMap,
      takenSeats: ctx.taken,
    });
  });
}
