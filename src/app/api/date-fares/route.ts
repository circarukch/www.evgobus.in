import { NextResponse } from "next/server";
import { dateSummaries, parsePlace } from "@/lib/search";
import { istDateString, isValidDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

/**
 * GET /api/date-fares?from=city:Guntur&to=city:Hyderabad&dates=2026-11-28,2026-11-29
 * Lowest fare, seats left and buses still to run on each date, for the
 * quick date chips in the search box. At most four dates, none in the past.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const from = parsePlace(q.get("from"));
  const to = parsePlace(q.get("to"));
  const today = istDateString();
  const dates = (q.get("dates") ?? "")
    .split(",")
    .filter((d) => isValidDateString(d) && d >= today)
    .slice(0, 4);
  if (!from || !to || dates.length === 0) return NextResponse.json({ dates: {} }, { status: 400 });
  const summaries = await dateSummaries(from, to, dates);
  return NextResponse.json(
    { dates: summaries },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } },
  );
}
