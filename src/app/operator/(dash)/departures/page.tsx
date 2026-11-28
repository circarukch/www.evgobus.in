import type { Metadata } from "next";
import Link from "next/link";
import { assignBusAction } from "@/app/operator/actions";
import { Card, Flash, PageTitle, Pill, btn, btnGhost, input } from "@/components/admin/ui";
import { dayTrips } from "@/lib/admin-data";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { requireOperator } from "@/lib/operators";
import { addDays, formatDay, formatTime, istDateString, isValidDateString, msUntil } from "@/lib/time";

export const metadata: Metadata = { title: "Departures" };

type SP = Promise<{ date?: string; ok?: string; error?: string }>;

export default async function DeparturesPage({ searchParams }: { searchParams: SP }) {
  const { operatorId } = await requireOperator("/operator/departures");
  const sp = await searchParams;
  const date = isValidDateString(sp.date) ? sp.date : istDateString();
  const [trips, buses] = await Promise.all([
    dayTrips(date, operatorId),
    db.bus.findMany({ where: { operatorId, active: true }, orderBy: { regNo: "asc" } }),
  ]);
  const busUse = new Map<string, number>();
  for (const t of trips)
    if (t.trip?.busId && t.trip.status !== "CANCELLED") busUse.set(t.trip.busId, (busUse.get(t.trip.busId) ?? 0) + 1);

  return (
    <>
      <PageTitle title="Departures" sub={`${formatDay(date, "long")} · ${trips.length} departures`}>
        <form className="flex items-center gap-2">
          <Link href={`/operator/departures?date=${addDays(date, -1)}`} className={btnGhost} aria-label="Previous day">
            ←
          </Link>
          <input type="date" name="date" defaultValue={date} className={`${input} w-40`} aria-label="Date" />
          <button className={btnGhost}>Go</button>
          <Link href={`/operator/departures?date=${addDays(date, 1)}`} className={btnGhost} aria-label="Next day">
            →
          </Link>
        </form>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />

      {trips.length === 0 && (
        <Card>
          No departures on this day.{" "}
          <Link href="/operator/schedules" className="font-semibold text-brand-800 hover:underline">
            Add departure times
          </Link>
        </Card>
      )}
      <div className="grid gap-3">
        {trips.map((x) => {
          const cancelled = x.trip?.status === "CANCELLED";
          const past = msUntil(x.departAt) < 0;
          const fits = buses.filter((b) => b.layoutId === x.schedule.layoutId);
          return (
            <Card key={x.schedule.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-extrabold text-brand-950">
                    <span className="tabular-nums">{formatTime(x.departAt)}</span> · {x.route.name}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {x.seatsSold}/{x.seatCount} seats · {x.bookings} bookings · {formatPaise(x.revenuePaise)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {cancelled ? (
                    <Pill tone="red">Cancelled</Pill>
                  ) : past ? (
                    <Pill>Departed</Pill>
                  ) : (
                    <Pill tone="green">On sale</Pill>
                  )}
                  {x.trip && (
                    <Link
                      href={`/operator/departures/${x.trip.id}`}
                      className="text-sm font-semibold text-brand-800 hover:underline"
                    >
                      Passenger list
                    </Link>
                  )}
                </div>
              </div>
              {cancelled && x.trip?.note && <p className="mt-2 text-sm text-red-700">Reason: {x.trip.note}</p>}
              {!cancelled && (
                <form
                  action={assignBusAction}
                  className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3"
                >
                  <input type="hidden" name="scheduleId" value={x.schedule.id} />
                  <input type="hidden" name="date" value={date} />
                  <label className="grid gap-1 text-xs font-semibold text-slate-600">
                    Bus
                    <select name="busId" defaultValue={x.trip?.busId ?? ""} className={`${input} w-64 max-w-full`}>
                      <option value="">Not assigned</option>
                      {fits.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.regNo} · {b.name}
                          {busUse.get(b.id) && b.id !== x.trip?.busId ? " (on another run)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className={btn}>Save</button>
                  {fits.length === 0 && (
                    <p className="w-full text-xs text-slate-500">
                      None of your buses has this departure&apos;s seat layout yet.
                    </p>
                  )}
                </form>
              )}
            </Card>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Need to cancel a whole departure? Ask EVGO support, so every passenger gets a refund and a message.
      </p>
    </>
  );
}
