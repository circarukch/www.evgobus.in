import { db } from "@/lib/db";
import { BookingError, confirmPaidBooking, createHeldBooking, type getBookingForCustomer } from "@/lib/booking";
import { ticketStops } from "@/lib/ticket";
import { getTripContext, seatCodes } from "@/lib/trips";
import { isoWeekday } from "@/lib/time";
import { tierFor } from "@/lib/miles";

type CustomerBooking = NonNullable<Awaited<ReturnType<typeof getBookingForCustomer>>>;

/** Fee per seat to change date without Flexi. */
export const CHANGE_FEE_PAISE_PER_SEAT = 9900;
/** Date changes close this many hours before boarding. */
export const CHANGE_CUTOFF_HOURS = 6;

export function canChangeDate(booking: CustomerBooking) {
  if (booking.status !== "CONFIRMED") return false;
  const { board } = ticketStops(booking);
  return board.at.getTime() - Date.now() > CHANGE_CUTOFF_HOURS * 3_600_000;
}

/** What the customer pays to move: free once with Flexi, else a fee plus any fare increase. */
export function changeCharge(booking: CustomerBooking, newFarePaise: number, gold = false) {
  const seats = booking.seats.length;
  const fareUp = booking.seats.reduce((sum, s) => sum + Math.max(0, newFarePaise - s.farePaise), 0);
  // Flexi and Gold-tier customers change for free (fare difference still applies).
  const fee = booking.flexi || gold ? 0 : CHANGE_FEE_PAISE_PER_SEAT * seats;
  return { fee, fareUp, total: fee + fareUp };
}

/** Departures on `date` with the same boarding and dropping points and enough seats. */
export async function changeOptions(booking: CustomerBooking, date: string) {
  const { board, drop } = ticketStops(booking);
  const schedules = await db.schedule.findMany({
    where: { routeId: booking.trip.schedule.routeId, active: true },
    orderBy: { departMinutes: "asc" },
  });
  const gold = !booking.agentId && (await tierFor(booking.userId)).name === "Gold";
  const out = [];
  for (const sch of schedules) {
    if (!sch.daysOfWeek.includes(isoWeekday(date))) continue;
    if (sch.id === booking.trip.scheduleId && booking.trip.serviceDate.toISOString().startsWith(date)) continue;
    const ctx = await getTripContext(sch.id, date, board.stop.slug, drop.stop.slug);
    if (!ctx || !ctx.bookingOpen || ctx.board.slug !== board.stop.slug || ctx.drop.slug !== drop.stop.slug) continue;
    const free = ctx.seatCount - ctx.taken.length;
    if (free < booking.seats.length) continue;
    const sameSeats = booking.seats.every((s) => !ctx.taken.includes(s.seatCode));
    out.push({ ctx, free, sameSeats, charge: changeCharge(booking, ctx.farePaise, gold) });
  }
  return out;
}

/**
 * Move a booking to another departure. Creates a new held booking linked to
 * the old one. With nothing to pay it is confirmed at once; otherwise the
 * customer pays on the new booking and the old one is released on payment.
 */
export async function changeDate(booking: CustomerBooking, scheduleId: string, date: string) {
  if (!canChangeDate(booking)) {
    throw new BookingError("changeClosed", { h: CHANGE_CUTOFF_HOURS });
  }
  const { board, drop } = ticketStops(booking);
  const ctx = await getTripContext(scheduleId, date, board.stop.slug, drop.stop.slug);
  if (
    !ctx ||
    ctx.board.slug !== board.stop.slug ||
    ctx.drop.slug !== drop.stop.slug ||
    ctx.schedule.routeId !== booking.trip.schedule.routeId
  ) {
    throw new BookingError("changeUnavailable");
  }

  // An earlier unfinished attempt still holds the one-to-one link; clear it.
  const previous = await db.booking.findUnique({ where: { rescheduledFromId: booking.id } });
  if (previous) {
    const live = previous.status === "PENDING_PAYMENT" && previous.holdExpiresAt && previous.holdExpiresAt > new Date();
    if (previous.status === "CONFIRMED" || live) {
      return previous;
    }
    await db.booking.update({ where: { id: previous.id }, data: { rescheduledFromId: null } });
  }

  // Keep the same seat numbers when free, otherwise take the first free ones.
  const taken = new Set(ctx.taken);
  const free = seatCodes(ctx.seatMap).filter((c) => !taken.has(c));
  const keep = booking.seats.every((s) => !taken.has(s.seatCode));
  const assigned = keep ? booking.seats.map((s) => s.seatCode) : free.slice(0, booking.seats.length);
  if (assigned.length < booking.seats.length) throw new BookingError("notEnoughSeats");

  const gold = !booking.agentId && (await tierFor(booking.userId)).name === "Gold";
  const charge = changeCharge(booking, ctx.farePaise, gold);
  const next = await createHeldBooking(
    {
      scheduleId,
      serviceDate: date,
      from: board.stop.slug,
      to: drop.stop.slug,
      phone: booking.contactPhone,
      email: booking.contactEmail ?? "",
      flexi: false,
      locale: booking.locale as "en" | "te" | "hi",
      passengers: booking.seats.map((s, i) => ({
        seat: assigned[i],
        name: s.passengerName,
        age: s.passengerAge,
        gender: s.passengerGender as "F" | "M" | "X",
      })),
    },
    { rescheduledFromId: booking.id, chargePaise: charge.total },
  );

  if (charge.total === 0) {
    await confirmPaidBooking({ bookingId: next.id, providerOrderId: null, providerPaymentId: null });
  }
  return next;
}
