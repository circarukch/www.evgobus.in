import { fail, ok, preflight, withAgent } from "@/lib/api";
import { parsePlace, searchTrips } from "@/lib/search";
import { isValidDateString, parseTime } from "@/lib/time";

export const OPTIONS = preflight;

/**
 * GET /api/v1/search?from=city:Guntur&to=city:Hyderabad&date=2026-12-10
 *   &mode=depart|arrive&time=HH:MM
 * mode=arrive finds buses that reach `to` by `time` on `date`, best first.
 */
export function GET(req: Request) {
  return withAgent(req, async () => {
    const q = new URL(req.url).searchParams;
    const from = parsePlace(q.get("from"));
    const to = parsePlace(q.get("to"));
    const date = q.get("date");
    const mode = q.get("mode") === "arrive" ? "arrive" : "depart";
    const timeRaw = q.get("time");
    const time = timeRaw ? parseTime(timeRaw) : null;
    if (!from || !to)
      return fail(400, "badPlace", "from and to must be like city:Guntur or stop:gnt-bus-stand (see /api/v1/places).");
    if (!isValidDateString(date)) return fail(400, "badDate", "date must be YYYY-MM-DD (IST).");
    if (timeRaw && time === null) return fail(400, "badTime", "time must be HH:MM, 24-hour IST.");
    const result = await searchTrips({ from, to, date, mode, time });
    return ok({
      best: result.bestKey,
      trips: result.options.map((o) => ({
        key: o.key,
        scheduleId: o.scheduleId,
        date: o.serviceDate,
        route: o.routeName,
        board: { ...o.board, at: o.board.at.toISOString() },
        drop: { ...o.drop, at: o.drop.at.toISOString() },
        durationMinutes: o.durationMinutes,
        chargingStops: o.hubs,
        farePaise: o.farePaise,
        seatsLeft: o.seatsLeft,
        seatCount: o.seatCount,
        cancelled: o.cancelled,
        bufferMinutes: o.bufferMinutes,
        tags: o.tags,
      })),
    });
  });
}
