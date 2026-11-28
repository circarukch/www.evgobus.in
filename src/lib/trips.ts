import { db } from "@/lib/db";
import { istInstant, isoWeekday, isValidDateString } from "@/lib/time";

export type Seat = { code: string; type: string; class: string };
export type SeatMap = { decks: { name: string; rows: (Seat | null)[][] }[] };

/** Booking closes this many minutes before the bus leaves the customer's boarding point. */
export const BOOKING_CUTOFF_MINUTES = 15;
export const MAX_SEATS_PER_BOOKING = 6;
export const HOLD_MINUTES = 10;

/** Statuses that occupy a seat (pending ones only while their hold is live). */
export function activeSeatFilter(now = new Date()) {
  return {
    OR: [{ status: "CONFIRMED" as const }, { status: "PENDING_PAYMENT" as const, holdExpiresAt: { gt: now } }],
  };
}

export function seatCodes(map: SeatMap): string[] {
  return map.decks.flatMap((d) =>
    d.rows
      .flat()
      .filter((s): s is Seat => s !== null)
      .map((s) => s.code),
  );
}

/**
 * Everything needed to sell seats on one dated run of a schedule between two
 * stops. Returns null when the schedule doesn't run that day or the stops
 * aren't a valid pair.
 */
export async function getTripContext(scheduleId: string, serviceDate: string, fromSlug?: string, toSlug?: string) {
  if (!isValidDateString(serviceDate)) return null;
  const schedule = await db.schedule.findUnique({
    where: { id: scheduleId },
    include: {
      layout: true,
      route: {
        include: { stops: { include: { stop: true }, orderBy: { sequence: "asc" } }, fares: true, operator: true },
      },
    },
  });
  if (!schedule || !schedule.active || !schedule.route.active) return null;
  // Partner operators sell only once EVGO has approved them.
  if (schedule.route.operator.status !== "ACTIVE") return null;

  const day = new Date(`${serviceDate}T00:00:00Z`);
  if (day < schedule.validFrom || (schedule.validTo && day > schedule.validTo)) return null;
  if (!schedule.daysOfWeek.includes(isoWeekday(serviceDate))) return null;

  const stops = schedule.route.stops.map((rs) => ({
    slug: rs.stop.slug,
    stopId: rs.stopId,
    name: rs.stop.name,
    city: rs.stop.city,
    landmark: rs.stop.landmark,
    sequence: rs.sequence,
    canBoard: rs.canBoard,
    canDrop: rs.canDrop,
    isHub: rs.stop.isEvgoHub,
    haltMinutes: rs.haltMinutes,
    distanceKm: rs.distanceKm,
    at: istInstant(serviceDate, schedule.departMinutes + rs.offsetMinutes),
  }));

  const boardOptions = stops.filter((s) => s.canBoard);
  const board = boardOptions.find((s) => s.slug === fromSlug) ?? boardOptions[0];
  if (!board) return null;
  const dropOptions = stops.filter((s) => s.canDrop && s.sequence > board.sequence);
  const drop = dropOptions.find((s) => s.slug === toSlug) ?? dropOptions[dropOptions.length - 1];
  if (!drop) return null;

  const fare = schedule.route.fares.find(
    (f) => f.fromStopId === board.stopId && f.toStopId === drop.stopId && f.seatClass === "STANDARD",
  );
  if (!fare) return null;

  const trip = await db.trip.findUnique({
    where: { scheduleId_serviceDate: { scheduleId, serviceDate: day } },
    include: {
      seats: {
        where: { booking: activeSeatFilter() },
        select: { seatCode: true, fromSeq: true, toSeq: true, passengerGender: true },
      },
      bus: true,
    },
  });

  const overlapping = (trip?.seats ?? []).filter((s) => s.fromSeq < drop.sequence && board.sequence < s.toSeq);
  const taken = new Set(overlapping.map((s) => s.seatCode));
  // Only the gender of whoever holds a taken seat, so women can choose to sit next to women.
  const takenGender: Record<string, string> = {};
  for (const s of overlapping) takenGender[s.seatCode] = s.passengerGender;

  const bookingOpen = trip?.status !== "CANCELLED" && board.at.getTime() - Date.now() > BOOKING_CUTOFF_MINUTES * 60_000;

  return {
    schedule,
    serviceDate,
    routeName: schedule.route.name,
    seatMap: schedule.layout.map as unknown as SeatMap,
    seatCount: schedule.layout.seatCount,
    stops,
    boardOptions,
    dropOptions,
    board,
    drop,
    farePaise: fare.amountPaise,
    distanceKm: Math.abs(drop.distanceKm - board.distanceKm),
    hubs: stops.filter((s) => s.isHub && s.sequence > board.sequence && s.sequence < drop.sequence),
    taken: [...taken],
    takenGender,
    trip,
    bookingOpen,
  };
}

export type TripContext = NonNullable<Awaited<ReturnType<typeof getTripContext>>>;
