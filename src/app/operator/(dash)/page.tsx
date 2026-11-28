import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageTitle, Pill, Stat, btn } from "@/components/admin/ui";
import { dayTrips } from "@/lib/admin-data";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { requireOperator } from "@/lib/operators";
import { formatTime, istDateString, istInstant, msUntil } from "@/lib/time";

export const metadata: Metadata = { title: "Overview" };

export default async function OperatorHome() {
  const { operatorId } = await requireOperator();
  const today = istDateString();
  const monthStart = istInstant(`${today.slice(0, 8)}01`, 0);
  const own = { trip: { schedule: { route: { operatorId } } } };

  const [trips, month, buses, layouts, routes, schedules] = await Promise.all([
    dayTrips(today, operatorId),
    db.booking.aggregate({
      where: { ...own, status: { in: ["CONFIRMED", "COMPLETED"] }, createdAt: { gte: monthStart } },
      _sum: { totalPaise: true, flexiPaise: true },
      _count: true,
    }),
    db.bus.count({ where: { operatorId, active: true } }),
    db.seatLayout.count({ where: { operatorId } }),
    db.route.findMany({
      where: { operatorId },
      include: { _count: { select: { stops: true, fares: true, schedules: true } } },
    }),
    db.schedule.count({ where: { active: true, route: { operatorId } } }),
  ]);
  const seatsMonth = await db.bookingSeat.count({
    where: { booking: { ...own, status: { in: ["CONFIRMED", "COMPLETED"] }, createdAt: { gte: monthStart } } },
  });
  const soldToday = trips.reduce((n, t) => n + t.seatsSold, 0);
  const capToday = trips.reduce((n, t) => n + t.seatCount, 0);

  const steps = [
    { done: layouts > 0 || buses > 0, text: "Draw your seat layout", href: "/operator/buses/layouts/new" },
    { done: buses > 0, text: "Add your buses", href: "/operator/buses" },
    { done: routes.length > 0, text: "Create a route", href: "/operator/routes" },
    {
      done: routes.some((r) => r._count.stops > 2),
      text: "Add pickup and drop points with times",
      href: routes[0] ? `/operator/routes/${routes[0].id}` : "/operator/routes",
    },
    {
      done: routes.some((r) => r._count.fares > 1),
      text: "Check fares",
      href: routes[0] ? `/operator/routes/${routes[0].id}#fares` : "/operator/routes",
    },
    { done: schedules > 0, text: "Add departure times", href: "/operator/schedules" },
  ];
  const left = steps.filter((s) => !s.done).length;

  return (
    <>
      <PageTitle title="Overview" sub="Today at a glance, and this month's sales." />

      {left > 0 && (
        <Card title={`Get set up · ${steps.length - left} of ${steps.length} done`} className="mb-5">
          <ol className="grid gap-2 sm:grid-cols-2">
            {steps.map((s, i) => (
              <li key={s.text}>
                <Link
                  href={s.href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ring-1 ${
                    s.done
                      ? "bg-leaf-50 text-leaf-700 ring-leaf-100"
                      : "bg-white text-brand-900 ring-slate-200 hover:bg-brand-50"
                  }`}
                >
                  <span
                    className={`grid size-6 shrink-0 place-items-center rounded-full text-xs ${
                      s.done ? "bg-leaf-500 text-white" : "bg-brand-100 text-brand-900"
                    }`}
                  >
                    {s.done ? "✓" : i + 1}
                  </span>
                  {s.text}
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Departures today" value={String(trips.length)} hint={`${soldToday}/${capToday} seats sold`} />
        <Stat
          label="Sales this month"
          value={formatPaise(month._sum.totalPaise ?? 0)}
          hint={`${month._count} bookings · ${seatsMonth} seats`}
        />
        <Stat label="Buses in service" value={String(buses)} />
        <Stat
          label="Routes on sale"
          value={String(routes.filter((r) => r.active).length)}
          hint={`${schedules} regular departures`}
        />
      </div>

      <Card title="Today's departures" className="mt-5">
        {trips.length === 0 ? (
          <p className="text-sm text-slate-500">No departures today.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {trips.map((t) => {
              const pct = t.seatCount ? Math.round((t.seatsSold / t.seatCount) * 100) : 0;
              return (
                <li key={t.schedule.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <span className="w-14 text-lg font-extrabold tabular-nums text-brand-950">
                    {formatTime(t.departAt)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{t.route.name}</span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                      <span
                        className="block h-full rounded-full bg-gradient-to-r from-brand-800 to-leaf-400"
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                  </span>
                  <span className="text-sm tabular-nums text-slate-600">
                    {t.seatsSold}/{t.seatCount} seats
                  </span>
                  {t.trip?.status === "CANCELLED" ? (
                    <Pill tone="red">Cancelled</Pill>
                  ) : msUntil(t.departAt) < 0 ? (
                    <Pill>Departed</Pill>
                  ) : t.trip?.busId ? (
                    <Pill tone="green">Bus assigned</Pill>
                  ) : (
                    <Pill tone="amber">No bus yet</Pill>
                  )}
                  {t.trip && (
                    <Link
                      href={`/operator/departures/${t.trip.id}`}
                      className="text-sm font-semibold text-brand-800 hover:underline"
                    >
                      Passengers
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Link href="/operator/departures" className={`${btn} mt-3`}>
          All departures
        </Link>
      </Card>
    </>
  );
}
