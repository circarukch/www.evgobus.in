import { db } from "@/lib/db";
import { addDays, isoWeekday, istDateString, istInstant, isValidDateString } from "@/lib/time";

type ScheduleLike = { daysOfWeek: number[]; validFrom: Date; validTo: Date | null };

export function runsOn(s: ScheduleLike, date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  return day >= s.validFrom && (!s.validTo || day <= s.validTo) && s.daysOfWeek.includes(isoWeekday(date));
}

/** Every departure on a date, with its trip row (if any booking or staff action created one) and sales. */
export async function dayTrips(date: string, operatorId?: string) {
  const day = new Date(`${date}T00:00:00Z`);
  const schedules = await db.schedule.findMany({
    where: { active: true, route: { active: true, ...(operatorId ? { operatorId } : {}) } },
    include: { route: true, layout: { select: { seatCount: true } } },
    orderBy: [{ route: { code: "asc" } }, { departMinutes: "asc" }],
  });
  const trips = await db.trip.findMany({
    where: { serviceDate: day, ...(operatorId ? { schedule: { route: { operatorId } } } : {}) },
    include: {
      bus: true,
      bookings: {
        where: { status: "CONFIRMED" },
        select: { totalPaise: true, flexiPaise: true, _count: { select: { seats: true } } },
      },
    },
  });
  const byId = new Map(trips.map((t) => [t.scheduleId, t]));
  return schedules
    .filter((s) => runsOn(s, date) || byId.has(s.id))
    .map((s) => {
      const trip = byId.get(s.id) ?? null;
      const seatsSold = trip?.bookings.reduce((n, b) => n + b._count.seats, 0) ?? 0;
      const revenuePaise = trip?.bookings.reduce((n, b) => n + b.totalPaise, 0) ?? 0;
      return {
        schedule: s,
        route: s.route,
        departAt: istInstant(date, s.departMinutes),
        seatCount: s.layout.seatCount,
        trip,
        seatsSold,
        bookings: trip?.bookings.length ?? 0,
        revenuePaise,
      };
    });
}

export type DayTrip = Awaited<ReturnType<typeof dayTrips>>[number];

/** Totals per service date for a date range (inclusive). */
export async function salesByServiceDate(from: string, to: string, operatorId?: string) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const trips = await dayTrips(d, operatorId);
    out.push({
      date: d,
      departures: trips.filter((t) => t.trip?.status !== "CANCELLED").length,
      cancelled: trips.filter((t) => t.trip?.status === "CANCELLED").length,
      seatsSold: trips.reduce((n, t) => n + t.seatsSold, 0),
      capacity: trips.reduce((n, t) => n + (t.trip?.status === "CANCELLED" ? 0 : t.seatCount), 0),
      revenuePaise: trips.reduce((n, t) => n + t.revenuePaise, 0),
    });
  }
  return out;
}

/** Money in and out by the day it happened (IST), for the finance report. */
export async function bookingsReport(from: string, to: string, operatorId?: string) {
  const start = istInstant(from, 0);
  const end = istInstant(addDays(to, 1), 0);
  return db.booking.findMany({
    where: {
      ...(operatorId ? { trip: { schedule: { route: { operatorId } } } } : {}),
      OR: [
        { createdAt: { gte: start, lt: end }, status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED", "RESCHEDULED"] } },
        { cancelledAt: { gte: start, lt: end } },
      ],
    },
    include: {
      seats: { select: { seatCode: true } },
      trip: { include: { schedule: { include: { route: { select: { code: true } } } } } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export const MAX_REPORT_DAYS = 62;

export function reportRange(sp: { from?: string; to?: string }) {
  const today = istDateString();
  let to = isValidDateString(sp.to) ? sp.to : today;
  let from = isValidDateString(sp.from) ? sp.from : addDays(to, -6);
  if (from > to) [from, to] = [to, from];
  if (addDays(from, MAX_REPORT_DAYS) < to) from = addDays(to, -MAX_REPORT_DAYS);
  return { from, to };
}
