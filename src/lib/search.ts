import { db } from "@/lib/db";
import { HOUSE_OPERATOR_ID, liveRouteWhere } from "@/lib/operators";
import { addDays, istInstant, isoWeekday } from "@/lib/time";

/**
 * A place the customer can pick: a whole city ("city:Hyderabad") or one
 * boarding/dropping point ("stop:hyd-ameerpet").
 */
export type PlaceRef = { kind: "city"; city: string } | { kind: "stop"; slug: string };

export type Place = {
  value: string;
  label: string;
  city: string;
  kind: "city" | "stop";
};

export function parsePlace(value: string | undefined | null): PlaceRef | null {
  if (!value) return null;
  const [kind, ...rest] = value.split(":");
  const id = rest.join(":").trim();
  if (!id) return null;
  if (kind === "city") return { kind: "city", city: id };
  if (kind === "stop") return { kind: "stop", slug: id };
  return null;
}

/** All cities and points served by an active route, for the search pickers. */
export async function listPlaces(): Promise<Place[]> {
  const stops = await db.stop.findMany({
    where: {
      routeStops: {
        some: { route: liveRouteWhere, OR: [{ canBoard: true }, { canDrop: true }] },
      },
    },
    orderBy: [{ city: "asc" }, { name: "asc" }],
  });

  const byCity = new Map<string, typeof stops>();
  for (const s of stops) {
    byCity.set(s.city, [...(byCity.get(s.city) ?? []), s]);
  }

  const places: Place[] = [];
  for (const [city, cityStops] of byCity) {
    places.push({ value: `city:${city}`, label: city, city, kind: "city" });
    if (cityStops.length > 1) {
      for (const s of cityStops) {
        places.push({ value: `stop:${s.slug}`, label: `${city} · ${s.name}`, city, kind: "stop" });
      }
    }
  }
  return places;
}

export type SearchMode = "depart" | "arrive";

export type SearchInput = {
  from: PlaceRef;
  to: PlaceRef;
  /** IST calendar date: the travel date (depart) or the date to reach by (arrive). */
  date: string;
  mode: SearchMode;
  /** Minutes after midnight. Depart mode: leave at or after. Arrive mode: reach by. */
  time: number | null;
};

export type TripOption = {
  key: string;
  scheduleId: string;
  serviceDate: string;
  routeName: string;
  /** Set when a partner operator (not EVGO itself) runs this bus. */
  operatorName: string | null;
  board: { slug: string; name: string; city: string; landmark: string | null; at: Date };
  drop: { slug: string; name: string; city: string; landmark: string | null; at: Date };
  durationMinutes: number;
  hubs: { name: string; haltMinutes: number }[];
  farePaise: number | null;
  seatsLeft: number;
  seatCount: number;
  /** Seats on this leg booked by women, for the women-travelling view. */
  womenOnBoard: number;
  cancelled: boolean;
  /** Arrive mode: minutes between reaching and the customer's deadline. */
  bufferMinutes: number | null;
  tags: string[];
};

export type SearchResult = {
  options: TripOption[];
  /** Arrive mode: the trip we recommend, if any. */
  bestKey: string | null;
};

function matches(ref: PlaceRef, stop: { slug: string; city: string }) {
  return ref.kind === "city" ? stop.city === ref.city : stop.slug === ref.slug;
}

export async function searchTrips(input: SearchInput): Promise<SearchResult> {
  const routes = await db.route.findMany({
    where: liveRouteWhere,
    include: {
      stops: { include: { stop: true }, orderBy: { sequence: "asc" } },
      fares: true,
      operator: { select: { id: true, name: true } },
      schedules: { where: { active: true }, include: { layout: true } },
    },
  });

  // Trips whose board/arrival time could fall on the chosen date may have
  // started the previous day (late-night departures), so look at both.
  const serviceDates = [addDays(input.date, -1), input.date];
  const now = new Date();
  const candidates: (TripOption & { fromSeq: number; toSeq: number })[] = [];

  for (const route of routes) {
    const boardStop = route.stops.find((rs) => rs.canBoard && matches(input.from, rs.stop));
    if (!boardStop) continue;
    const dropStops = route.stops.filter(
      (rs) => rs.canDrop && rs.sequence > boardStop.sequence && matches(input.to, rs.stop),
    );
    // A city search drops at the first point in that city; a point search
    // drops exactly there.
    const dropStop = dropStops[0];
    if (!dropStop) continue;

    const hubs = route.stops
      .filter((rs) => rs.stop.isEvgoHub && rs.sequence > boardStop.sequence && rs.sequence < dropStop.sequence)
      .map((rs) => ({ name: rs.stop.name, haltMinutes: rs.haltMinutes }));

    const fare = route.fares.find(
      (f) => f.fromStopId === boardStop.stopId && f.toStopId === dropStop.stopId && f.seatClass === "STANDARD",
    );

    for (const schedule of route.schedules) {
      for (const serviceDate of serviceDates) {
        const day = new Date(`${serviceDate}T00:00:00Z`);
        if (day < schedule.validFrom) continue;
        if (schedule.validTo && day > schedule.validTo) continue;
        if (!schedule.daysOfWeek.includes(isoWeekday(serviceDate))) continue;

        const boardAt = istInstant(serviceDate, schedule.departMinutes + boardStop.offsetMinutes);
        const dropAt = istInstant(serviceDate, schedule.departMinutes + dropStop.offsetMinutes);
        if (boardAt <= now) continue;

        candidates.push({
          key: `${schedule.id}_${serviceDate}`,
          scheduleId: schedule.id,
          serviceDate,
          routeName: route.name,
          operatorName: route.operator.id === HOUSE_OPERATOR_ID ? null : route.operator.name,
          board: {
            slug: boardStop.stop.slug,
            name: boardStop.stop.name,
            city: boardStop.stop.city,
            landmark: boardStop.stop.landmark,
            at: boardAt,
          },
          drop: {
            slug: dropStop.stop.slug,
            name: dropStop.stop.name,
            city: dropStop.stop.city,
            landmark: dropStop.stop.landmark,
            at: dropAt,
          },
          durationMinutes: dropStop.offsetMinutes - boardStop.offsetMinutes,
          hubs,
          farePaise: fare?.amountPaise ?? null,
          seatsLeft: schedule.layout.seatCount,
          womenOnBoard: 0,
          seatCount: schedule.layout.seatCount,
          cancelled: false,
          bufferMinutes: null,
          tags: [],
          fromSeq: boardStop.sequence,
          toSeq: dropStop.sequence,
        });
      }
    }
  }

  const options = filterForMode(candidates, input);
  await applyInventory(options);

  let bestKey: string | null = null;
  if (input.mode === "arrive") {
    const best = options.find((o) => !o.cancelled && o.seatsLeft > 0);
    if (best) {
      bestKey = best.key;
      best.tags.push("Best match");
    }
  }
  const cheapest = options
    .filter((o) => !o.cancelled && o.seatsLeft > 0 && o.farePaise !== null)
    .sort((a, b) => a.farePaise! - b.farePaise!)[0];
  if (cheapest && options.length > 1 && cheapest.farePaise! < Math.max(...options.map((o) => o.farePaise ?? 0))) {
    cheapest.tags.push("Lowest fare");
  }

  return {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    options: options.map(({ fromSeq, toSeq, ...o }) => o),
    bestKey,
  };
}

function filterForMode<T extends TripOption>(candidates: T[], input: SearchInput): T[] {
  if (input.mode === "depart") {
    const dayStart = istInstant(input.date, 0);
    const dayEnd = istInstant(input.date, 24 * 60);
    const after = input.time === null ? dayStart : istInstant(input.date, input.time);
    return candidates
      .filter((c) => c.board.at >= after && c.board.at < dayEnd)
      .sort((a, b) => a.board.at.getTime() - b.board.at.getTime());
  }

  // Arrive mode: reach on or before the deadline, and not absurdly early.
  // Without a time, "reach by" means any time that day.
  const deadline = istInstant(input.date, input.time ?? 24 * 60 - 1);
  const earliest = new Date(deadline.getTime() - 12 * 60 * 60_000);
  return candidates
    .filter((c) => c.drop.at <= deadline && c.drop.at >= earliest)
    .map((c) => ({
      ...c,
      bufferMinutes: Math.round((deadline.getTime() - c.drop.at.getTime()) / 60_000),
    }))
    .sort((a, b) => b.drop.at.getTime() - a.drop.at.getTime());
}

/** Fill in seats left and cancellations from dated trips that already exist. */
async function applyInventory(options: (TripOption & { fromSeq: number; toSeq: number })[]) {
  if (options.length === 0) return;
  const trips = await db.trip.findMany({
    where: {
      OR: options.map((o) => ({
        scheduleId: o.scheduleId,
        serviceDate: new Date(`${o.serviceDate}T00:00:00Z`),
      })),
    },
    include: {
      seats: {
        where: {
          booking: {
            OR: [{ status: "CONFIRMED" }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } }],
          },
        },
        select: { seatCode: true, fromSeq: true, toSeq: true, passengerGender: true },
      },
    },
  });

  for (const o of options) {
    const trip = trips.find(
      (t) => t.scheduleId === o.scheduleId && t.serviceDate.toISOString().startsWith(o.serviceDate),
    );
    if (!trip) continue;
    if (trip.status === "CANCELLED") o.cancelled = true;
    // A seat is taken for this customer if any sold segment overlaps theirs.
    const overlapping = trip.seats.filter((s) => s.fromSeq < o.toSeq && o.fromSeq < s.toSeq);
    const taken = new Set(overlapping.map((s) => s.seatCode));
    o.seatsLeft = Math.max(0, o.seatCount - taken.size);
    o.womenOnBoard = new Set(overlapping.filter((s) => s.passengerGender === "F").map((s) => s.seatCode)).size;
  }
}

/** Lowest fare and seats left per date, for the date strip. */
export async function dateSummaries(from: PlaceRef, to: PlaceRef, dates: string[]) {
  const out: Record<string, { minFarePaise: number | null; seatsLeft: number; buses: number }> = {};
  for (const date of dates) {
    const { options } = await searchTrips({ from, to, date, mode: "depart", time: null });
    const open = options.filter((o) => !o.cancelled && o.seatsLeft > 0);
    const fares = open.map((o) => o.farePaise).filter((f): f is number => f !== null);
    out[date] = {
      minFarePaise: fares.length ? Math.min(...fares) : null,
      seatsLeft: open.reduce((sum, o) => sum + o.seatsLeft, 0),
      buses: open.length,
    };
  }
  return out;
}
