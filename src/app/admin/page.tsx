import Link from "next/link";
import { Card, PageTitle, Stat, Table, td } from "@/components/admin/ui";
import { dayTrips, salesByServiceDate } from "@/lib/admin-data";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { addDays, formatDay, formatTime, istDateString, istInstant, msUntil } from "@/lib/time";

export default async function AdminHome() {
  const today = istDateString();
  const [week, todayTrips, soldToday, nextNoBus] = await Promise.all([
    salesByServiceDate(today, addDays(today, 6)),
    dayTrips(today),
    db.booking.aggregate({
      where: { status: { in: ["CONFIRMED", "COMPLETED"] }, createdAt: { gte: istInstant(today, 0) } },
      _sum: { totalPaise: true },
      _count: true,
    }),
    dayTrips(addDays(today, 1)),
  ]);
  const t = week[0];
  const upcoming = todayTrips.filter(
    (x) => msUntil(x.departAt) > -3_600_000 && x.trip?.status !== "CANCELLED",
  );
  const unassigned = [...todayTrips, ...nextNoBus].filter(
    (x) => !x.trip?.bus && x.trip?.status !== "CANCELLED" && msUntil(x.departAt) > 0,
  );
  const weekSeats = week.reduce((n, d) => n + d.seatsSold, 0);
  const weekCap = week.reduce((n, d) => n + d.capacity, 0);

  return (
    <>
      <PageTitle title="Overview" sub={`Today, ${formatDay(today, "long")}`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Sold today"
          value={formatPaise(soldToday._sum.totalPaise ?? 0)}
          hint={`${soldToday._count} bookings made today`}
        />
        <Stat
          label="Travelling today"
          value={String(t.seatsSold)}
          hint={`of ${t.capacity} seats on ${t.departures} departures`}
        />
        <Stat
          label="Next 7 days"
          value={String(weekSeats)}
          hint={`seats sold · ${weekCap ? Math.round((weekSeats / weekCap) * 100) : 0}% full`}
        />
        <Stat label="Buses to assign" value={String(unassigned.length)} hint="today and tomorrow" />
      </div>

      <div className="mt-5 grid gap-5 2xl:grid-cols-2">
        <Card title="Next 7 days">
          <Table head={["Day", "Departures", "Seats sold", "Load", "Fare revenue"]}>
            {week.map((d) => (
              <tr key={d.date}>
                <td className={td}>
                  <Link
                    href={`/admin/trips?date=${d.date}`}
                    className="font-semibold text-brand-900 underline-offset-2 hover:underline"
                  >
                    {formatDay(d.date)}
                  </Link>
                </td>
                <td className={td}>
                  {d.departures}
                  {d.cancelled > 0 && <span className="text-red-700"> · {d.cancelled} cancelled</span>}
                </td>
                <td className={`${td} tabular-nums`}>{d.seatsSold}</td>
                <td className={td}>
                  <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full bg-leaf-500"
                      style={{ width: `${d.capacity ? Math.min(100, (d.seatsSold / d.capacity) * 100) : 0}%` }}
                    />
                  </div>
                </td>
                <td className={`${td} tabular-nums`}>{formatPaise(d.revenuePaise)}</td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Leaving soon">
          {upcoming.length === 0 ? (
            <p className="text-sm text-slate-500">No more departures today.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.slice(0, 8).map((x) => (
                <li key={x.schedule.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    <b className="tabular-nums">{formatTime(x.departAt)}</b> · {x.route.name}
                  </span>
                  <span className="text-slate-600">
                    {x.seatsSold}/{x.seatCount} seats ·{" "}
                    {x.trip?.bus ? x.trip.bus.regNo : <span className="font-semibold text-amber-700">no bus</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={`/admin/trips?date=${today}`}
            className="mt-3 inline-block text-sm font-semibold text-brand-800 hover:underline"
          >
            All of today&apos;s trips →
          </Link>
        </Card>
      </div>
    </>
  );
}
