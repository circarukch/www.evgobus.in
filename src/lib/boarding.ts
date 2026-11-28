import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { formatDay, formatTime, istInstant } from "@/lib/time";

export type ScanResult =
  | { ok: true; pnr: string; seats: string[]; names: string[]; already: boolean; board: string }
  | { ok: false; message: string; pnr?: string };

const sameToken = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Read what the conductor scanned or typed: the ticket QR holds the ticket
 * link (…/booking/EVXXXXXX?t=token); a typed PNR works too, since the
 * conductor also checks the passenger list by eye.
 */
export function parseTicket(raw: string): { pnr: string; token: string | null } | null {
  const text = raw.trim();
  const m = text.match(/\/booking\/(EV[A-Z0-9]{6})(?:\?(?:.*&)?t=([A-Za-z0-9_-]+))?/i);
  if (m) return { pnr: m[1].toUpperCase(), token: m[2] ?? null };
  const pnr = text.toUpperCase().replace(/\s+/g, "");
  return /^EV[A-Z0-9]{6}$/.test(pnr) ? { pnr, token: null } : null;
}

/** Board every seat on a ticket, checking it belongs to this trip. */
export async function boardTicket(tripId: string, raw: string, staffId: string): Promise<ScanResult> {
  const parsed = parseTicket(raw);
  if (!parsed) return { ok: false, message: "That isn't an EVGO ticket. Scan the QR or type the 8-character PNR." };
  const b = await db.booking.findUnique({
    where: { pnr: parsed.pnr },
    include: {
      seats: { orderBy: { seatCode: "asc" } },
      trip: { include: { schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } } } },
    },
  });
  if (!b) return { ok: false, message: `No ticket ${parsed.pnr}.`, pnr: parsed.pnr };
  if (parsed.token && !sameToken(parsed.token, b.accessToken)) {
    return {
      ok: false,
      message: `QR for ${b.pnr} doesn't match our records. Check ID and the passenger list.`,
      pnr: b.pnr,
    };
  }
  if (b.tripId !== tripId) {
    const date = b.trip.serviceDate.toISOString().slice(0, 10);
    return {
      ok: false,
      pnr: b.pnr,
      message: `Wrong bus: ${b.pnr} is for ${formatDay(date)} ${formatTime(istInstant(date, b.trip.schedule.departMinutes))}, ${b.trip.schedule.route.name}.`,
    };
  }
  if (b.status !== "CONFIRMED") {
    return {
      ok: false,
      pnr: b.pnr,
      message: `${b.pnr} is ${b.status.toLowerCase().replace("_", " ")}, not a valid ticket.`,
    };
  }
  const already = b.seats.every((s) => s.boardedAt);
  if (!already) {
    await db.bookingSeat.updateMany({
      where: { bookingId: b.id, boardedAt: null },
      data: { boardedAt: new Date(), boardedById: staffId },
    });
  }
  const board = b.trip.schedule.route.stops.find((s) => s.sequence === b.fromSeq)?.stop.name ?? "";
  return {
    ok: true,
    pnr: b.pnr,
    seats: b.seats.map((s) => s.seatCode),
    names: b.seats.map((s) => s.passengerName),
    already,
    board,
  };
}

/** The conductor's passenger list, in boarding order. */
export async function manifest(tripId: string) {
  const trip = await db.trip.findUnique({
    where: { id: tripId },
    include: {
      bus: true,
      schedule: {
        include: { route: { include: { stops: { include: { stop: true }, orderBy: { sequence: "asc" } } } } },
      },
      bookings: {
        where: { status: { in: ["CONFIRMED", "COMPLETED"] } },
        include: { seats: { orderBy: { seatCode: "asc" } } },
        orderBy: { fromSeq: "asc" },
      },
    },
  });
  if (!trip) return null;
  const date = trip.serviceDate.toISOString().slice(0, 10);
  const stops = trip.schedule.route.stops;
  const groups = stops
    .map((rs) => ({
      stop: rs.stop,
      at: istInstant(date, trip.schedule.departMinutes + rs.offsetMinutes),
      bookings: trip.bookings.filter((b) => b.fromSeq === rs.sequence),
    }))
    .filter((g) => g.bookings.length > 0);
  const seats = trip.bookings.flatMap((b) => b.seats);
  return {
    trip,
    date,
    groups,
    dropName: (seq: number) => stops.find((s) => s.sequence === seq)?.stop.name ?? "",
    total: seats.length,
    boarded: seats.filter((s) => s.boardedAt).length,
  };
}
