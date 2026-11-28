import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Route editing that is safe with live bookings. Bookings, seats and waitlist
 * entries store stop positions (sequence numbers), so inserting a stop shifts
 * them all in the same transaction and seat availability stays correct.
 */

export class RouteEditError extends Error {}

/** A unique, URL-safe stop code from a city and a name. */
export async function uniqueStopSlug(city: string, name: string) {
  const base =
    `${city}-${name}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50) || "stop";
  let slug = base;
  for (let i = 2; await db.stop.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
  return slug;
}

/** Rounded fare in paise for a distance, at a rate and minimum in rupees. */
export const formulaFare = (km: number, perKm: number, minRupees: number) =>
  Math.max(minRupees, Math.round((km * perKm) / 10) * 10) * 100;

/** The route's current average rate, so new stops get sensible starting fares. */
async function routeRate(tx: Prisma.TransactionClient, routeId: string) {
  const stops = await tx.routeStop.findMany({ where: { routeId } });
  const km = new Map(stops.map((s) => [s.stopId, s.distanceKm]));
  const fares = await tx.fare.findMany({ where: { routeId, seatClass: "STANDARD" } });
  let paise = 0;
  let dist = 0;
  for (const f of fares) {
    const d = Math.abs((km.get(f.toStopId) ?? 0) - (km.get(f.fromStopId) ?? 0));
    if (d > 0) {
      paise += f.amountPaise;
      dist += d;
    }
  }
  const perKm = dist > 0 ? paise / 100 / dist : 2.2;
  const min = 100;
  return { perKm, min };
}

/** Fill in fares for bookable pairs that have none yet (never overwrites a fare). */
export async function fillMissingFares(tx: Prisma.TransactionClient, routeId: string) {
  const { perKm, min } = await routeRate(tx, routeId);
  const stops = await tx.routeStop.findMany({ where: { routeId }, orderBy: { sequence: "asc" } });
  const have = new Set(
    (await tx.fare.findMany({ where: { routeId, seatClass: "STANDARD" } })).map((f) => `${f.fromStopId}_${f.toStopId}`),
  );
  const data = [];
  for (const a of stops)
    for (const b of stops) {
      if (b.sequence <= a.sequence || !a.canBoard || !b.canDrop || have.has(`${a.stopId}_${b.stopId}`)) continue;
      data.push({
        routeId,
        fromStopId: a.stopId,
        toStopId: b.stopId,
        amountPaise: formulaFare(Math.abs(b.distanceKm - a.distanceKm), perKm, min),
      });
    }
  if (data.length) await tx.fare.createMany({ data });
  return data.length;
}

/** Replace every fare on a route from a per-km rate. */
export async function recalcFares(routeId: string, perKm: number, minRupees: number) {
  const stops = await db.routeStop.findMany({ where: { routeId }, orderBy: { sequence: "asc" } });
  await db.$transaction(async (tx) => {
    await tx.fare.deleteMany({ where: { routeId } });
    const data = [];
    for (const a of stops)
      for (const b of stops) {
        if (b.sequence <= a.sequence || !a.canBoard || !b.canDrop) continue;
        data.push({
          routeId,
          fromStopId: a.stopId,
          toStopId: b.stopId,
          amountPaise: formulaFare(Math.abs(b.distanceKm - a.distanceKm), perKm, minRupees),
        });
      }
    await tx.fare.createMany({ data });
  });
}

/** Shift stored stop positions on this route at or after `from` by `by` (+1 or -1). */
async function shiftPositions(tx: Prisma.TransactionClient, routeId: string, from: number, by: number) {
  // Two steps so the (routeId, sequence) unique index never sees a clash mid-update.
  await tx.$executeRaw`UPDATE "RouteStop" SET sequence = sequence + 10000 WHERE "routeId" = ${routeId} AND sequence >= ${from}`;
  await tx.$executeRaw`UPDATE "RouteStop" SET sequence = sequence - 10000 + ${by} WHERE "routeId" = ${routeId} AND sequence >= 10000`;
  for (const col of ["fromSeq", "toSeq"] as const) {
    const c = Prisma.raw(`"${col}"`);
    await tx.$executeRaw`
      UPDATE "Booking" b SET ${c} = b.${c} + ${by}
      FROM "Trip" t JOIN "Schedule" s ON s.id = t."scheduleId"
      WHERE b."tripId" = t.id AND s."routeId" = ${routeId} AND b.${c} >= ${from}`;
    await tx.$executeRaw`
      UPDATE "BookingSeat" bs SET ${c} = bs.${c} + ${by}
      FROM "Trip" t JOIN "Schedule" s ON s.id = t."scheduleId"
      WHERE bs."tripId" = t.id AND s."routeId" = ${routeId} AND bs.${c} >= ${from}`;
    await tx.$executeRaw`
      UPDATE "WaitlistEntry" w SET ${c} = w.${c} + ${by}
      FROM "Schedule" s
      WHERE w."scheduleId" = s.id AND s."routeId" = ${routeId} AND w.${c} >= ${from}`;
  }
}

export type NewPoint = {
  stopId: string;
  /** Put the new point after this position (1 = after the first stop). */
  after: number;
  offsetMinutes: number;
  distanceKm: number;
  haltMinutes: number;
  canBoard: boolean;
  canDrop: boolean;
};

/** Add a pickup/drop point between two existing stops. */
export async function insertStop(routeId: string, p: NewPoint) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Route" WHERE id = ${routeId} FOR UPDATE`;
    const stops = await tx.routeStop.findMany({ where: { routeId }, orderBy: { sequence: "asc" } });
    if (stops.some((s) => s.stopId === p.stopId)) throw new RouteEditError("That point is already on this route");
    const prev = stops.find((s) => s.sequence === p.after);
    const next = stops.find((s) => s.sequence === p.after + 1);
    if (!prev) throw new RouteEditError("Pick where the new point goes");
    if (p.offsetMinutes < prev.offsetMinutes + prev.haltMinutes)
      throw new RouteEditError(
        `It must be reached after ${prev.offsetMinutes + prev.haltMinutes} minutes (the stop before it)`,
      );
    if (next && p.offsetMinutes + p.haltMinutes > next.offsetMinutes)
      throw new RouteEditError(`It must be reached before ${next.offsetMinutes} minutes (the stop after it)`);
    if (p.distanceKm < prev.distanceKm || (next && p.distanceKm > next.distanceKm))
      throw new RouteEditError("Km from start must sit between the stops before and after it");
    const sequence = p.after + 1;
    if (next) await shiftPositions(tx, routeId, sequence, 1);
    await tx.routeStop.create({
      data: {
        routeId,
        stopId: p.stopId,
        sequence,
        offsetMinutes: p.offsetMinutes,
        distanceKm: p.distanceKm,
        haltMinutes: p.haltMinutes,
        canBoard: p.canBoard,
        canDrop: p.canDrop,
      },
    });
    if (!next) await tx.route.update({ where: { id: routeId }, data: { distanceKm: p.distanceKm } });
    return fillMissingFares(tx, routeId);
  });
}

/**
 * Take a point off a route. Refused once anyone has booked to or from it,
 * since their ticket names it; switch off boarding and dropping there instead.
 */
export async function removeStop(routeId: string, routeStopId: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Route" WHERE id = ${routeId} FOR UPDATE`;
    const rs = await tx.routeStop.findFirst({ where: { id: routeStopId, routeId } });
    if (!rs) throw new RouteEditError("Stop not found on this route");
    const count = await tx.routeStop.count({ where: { routeId } });
    if (count <= 2) throw new RouteEditError("A route needs at least two stops");
    const used = await tx.booking.count({
      where: {
        trip: { schedule: { routeId } },
        OR: [{ fromSeq: rs.sequence }, { toSeq: rs.sequence }],
      },
    });
    if (used > 0)
      throw new RouteEditError(
        `${used} booking${used === 1 ? " uses" : "s use"} this point. Untick Board and Drop for it instead, so nobody new can pick it.`,
      );
    await tx.fare.deleteMany({ where: { routeId, OR: [{ fromStopId: rs.stopId }, { toStopId: rs.stopId }] } });
    await tx.routeStop.delete({ where: { id: rs.id } });
    await shiftPositions(tx, routeId, rs.sequence + 1, -1);
    const last = await tx.routeStop.findFirst({ where: { routeId }, orderBy: { sequence: "desc" } });
    if (last) await tx.route.update({ where: { id: routeId }, data: { distanceKm: last.distanceKm } });
  });
}
