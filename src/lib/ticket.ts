import type { getBookingForCustomer } from "@/lib/booking";
import { istInstant } from "@/lib/time";

type CustomerBooking = NonNullable<Awaited<ReturnType<typeof getBookingForCustomer>>>;

function stopAt(booking: CustomerBooking, seq: number) {
  const rs = booking.trip.schedule.route.stops.find((s) => s.sequence === seq)!;
  const date = booking.trip.serviceDate.toISOString().slice(0, 10);
  return { ...rs, at: istInstant(date, booking.trip.schedule.departMinutes + rs.offsetMinutes) };
}

export function boardTimeFor(booking: CustomerBooking) {
  return stopAt(booking, booking.fromSeq).at;
}

export function ticketStops(booking: CustomerBooking) {
  const board = stopAt(booking, booking.fromSeq);
  const drop = stopAt(booking, booking.toSeq);
  return { board, drop, distanceKm: Math.abs(drop.distanceKm - board.distanceKm) };
}
