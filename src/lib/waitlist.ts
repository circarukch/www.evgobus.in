import { db } from "@/lib/db";
import { sendWaitlistOpen } from "@/lib/notify";
import { activeSeatFilter } from "@/lib/trips";
import { formatDay, formatTime, istDateString, istInstant } from "@/lib/time";

export async function joinWaitlist(entry: {
  scheduleId: string;
  serviceDate: string;
  fromSlug: string;
  toSlug: string;
  fromSeq: number;
  toSeq: number;
  phone: string;
  seats: number;
  locale?: string;
}) {
  const serviceDate = new Date(`${entry.serviceDate}T00:00:00Z`);
  await db.waitlistEntry.upsert({
    where: {
      scheduleId_serviceDate_fromSeq_toSeq_phone: {
        scheduleId: entry.scheduleId,
        serviceDate,
        fromSeq: entry.fromSeq,
        toSeq: entry.toSeq,
        phone: entry.phone,
      },
    },
    update: { seats: entry.seats, notifiedAt: null },
    create: { ...entry, serviceDate },
  });
}

/**
 * After seats free up on a trip (cancellation, reschedule), alert waiting
 * customers whose journey now has enough seats. Each person is alerted once;
 * it's first come, first served from there.
 */
export async function notifyWaitlist(freedBookingId: string) {
  const freed = await db.booking.findUnique({
    where: { id: freedBookingId },
    include: {
      trip: {
        include: {
          schedule: { include: { layout: true, route: { include: { stops: { include: { stop: true } } } } } },
        },
      },
    },
  });
  if (!freed) return 0;
  const { trip } = freed;
  const date = trip.serviceDate.toISOString().slice(0, 10);

  const waiting = await db.waitlistEntry.findMany({
    where: { scheduleId: trip.scheduleId, serviceDate: trip.serviceDate, notifiedAt: null },
    orderBy: { createdAt: "asc" },
  });
  let sent = 0;
  for (const w of waiting) {
    if (w.toSeq <= freed.fromSeq || w.fromSeq >= freed.toSeq) continue;
    const takenCount = await db.bookingSeat.findMany({
      where: { tripId: trip.id, fromSeq: { lt: w.toSeq }, toSeq: { gt: w.fromSeq }, booking: activeSeatFilter() },
      select: { seatCode: true },
      distinct: ["seatCode"],
    });
    if (trip.schedule.layout.seatCount - takenCount.length < w.seats) continue;

    const stop = (seq: number) => trip.schedule.route.stops.find((s) => s.sequence === seq)!;
    const board = stop(w.fromSeq);
    const drop = stop(w.toSeq);
    const boardAt = istInstant(date, trip.schedule.departMinutes + board.offsetMinutes);
    if (boardAt <= new Date()) continue;
    const site = process.env.SITE_URL ?? "https://www.evgobus.in";
    await sendWaitlistOpen(
      w.phone,
      {
        date: formatDay(istDateString(boardAt), "short", w.locale),
        time: formatTime(boardAt, w.locale),
        from: board.stop.name,
        to: drop.stop.name,
        link: `${site}/book/${trip.scheduleId}/${date}?from=${w.fromSlug}&to=${w.toSlug}`,
      },
      w.locale,
    );
    await db.waitlistEntry.update({ where: { id: w.id }, data: { notifiedAt: new Date() } });
    sent++;
  }
  return sent;
}
