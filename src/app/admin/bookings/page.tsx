import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { Card, PageTitle, Pill, STATUS_TONE, Table, btn, input, td } from "@/components/admin/ui";
import { normalisePhone } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDay, formatTime, istInstant } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings" };

type SP = Promise<{ q?: string; trip?: string }>;

export default async function BookingsPage({ searchParams }: { searchParams: SP }) {
  const { q = "", trip: tripId } = await searchParams;
  const query = q.trim();
  const phone = normalisePhone(query);

  let where: Prisma.BookingWhereInput;
  let title = "Latest bookings";
  if (tripId) {
    where = { tripId, status: { in: ["CONFIRMED", "COMPLETED", "PENDING_PAYMENT"] } };
    title = "Passenger list";
  } else if (phone) {
    where = { contactPhone: phone };
    title = `Bookings for ${phone}`;
  } else if (query) {
    where = {
      OR: [
        { pnr: { contains: query.toUpperCase() } },
        { seats: { some: { passengerName: { contains: query, mode: "insensitive" } } } },
        { contactEmail: { contains: query, mode: "insensitive" } },
      ],
    };
    title = `Results for “${query}”`;
  } else {
    where = { status: { not: "EXPIRED" } };
  }

  const [bookings, trip] = await Promise.all([
    db.booking.findMany({
      where,
      include: {
        seats: { orderBy: { seatCode: "asc" } },
        trip: {
          include: {
            bus: true,
            schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } },
          },
        },
      },
      orderBy: tripId ? { fromSeq: "asc" } : { createdAt: "desc" },
      take: tripId ? 200 : 50,
    }),
    tripId
      ? db.trip.findUnique({ where: { id: tripId }, include: { schedule: { include: { route: true } }, bus: true } })
      : null,
  ]);

  const stopName = (b: (typeof bookings)[number], seq: number) =>
    b.trip.schedule.route.stops.find((s) => s.sequence === seq)?.stop;

  return (
    <>
      <PageTitle
        title={title}
        sub={
          trip
            ? `${trip.schedule.route.name} · ${formatDay(trip.serviceDate.toISOString().slice(0, 10), "long")} ${formatTime(
                istInstant(trip.serviceDate.toISOString().slice(0, 10), trip.schedule.departMinutes),
              )} · ${trip.bus?.regNo ?? "no bus yet"}`
            : "Search by PNR, mobile number, passenger name or email"
        }
      >
        <form className="flex w-full gap-2 sm:w-auto" role="search">
          <input
            name="q"
            defaultValue={query}
            placeholder="PNR, phone or name"
            className={`${input} sm:w-64`}
            aria-label="Search bookings"
          />
          <button className={btn}>Search</button>
        </form>
      </PageTitle>

      <Card>
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings found.</p>
        ) : (
          <Table head={["PNR", "Passengers", "Trip", "From → to", "Paid", "Status"]}>
            {bookings.map((b) => {
              const date = b.trip.serviceDate.toISOString().slice(0, 10);
              return (
                <tr key={b.id}>
                  <td className={td}>
                    <Link
                      href={`/admin/bookings/${b.pnr}`}
                      className="font-mono font-bold text-brand-900 underline-offset-2 hover:underline"
                    >
                      {b.pnr}
                    </Link>
                    <p className="text-xs text-slate-500">{b.contactPhone}</p>
                  </td>
                  <td className={td}>
                    {b.seats.map((s) => (
                      <p key={s.id}>
                        <b className="tabular-nums">{s.seatCode}</b> {s.passengerName}{" "}
                        <span className="text-slate-500">
                          {s.passengerGender}/{s.passengerAge}
                        </span>
                      </p>
                    ))}
                  </td>
                  <td className={td}>
                    {formatDay(date)} {formatTime(istInstant(date, b.trip.schedule.departMinutes))}
                    <p className="text-xs text-slate-500">{b.trip.schedule.route.code}</p>
                  </td>
                  <td className={td}>
                    {stopName(b, b.fromSeq)?.name} → {stopName(b, b.toSeq)?.name}
                  </td>
                  <td className={`${td} tabular-nums`}>
                    {formatPaise(b.totalPaise)}
                    {b.refundPaise ? <p className="text-xs text-red-700">−{formatPaise(b.refundPaise)}</p> : null}
                  </td>
                  <td className={td}>
                    <Pill tone={STATUS_TONE[b.status]}>{b.status.replace("_", " ").toLowerCase()}</Pill>
                    {b.flexi && <p className="mt-1 text-xs font-semibold text-leaf-700">Flexi</p>}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
