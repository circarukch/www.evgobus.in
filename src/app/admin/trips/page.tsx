import type { Metadata } from "next";
import Link from "next/link";
import { assignBusAction, cancelTripAction, reopenTripAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, btn, btnDanger, btnGhost, input } from "@/components/admin/ui";
import { dayTrips } from "@/lib/admin-data";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { addDays, formatDay, formatTime, istDateString, isValidDateString, msUntil } from "@/lib/time";

export const metadata: Metadata = { title: "Trips" };

type SP = Promise<{ date?: string; ok?: string; error?: string }>;

export default async function TripsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const date = isValidDateString(sp.date) ? sp.date : istDateString();
  const [trips, buses] = await Promise.all([
    dayTrips(date),
    db.bus.findMany({ where: { active: true }, orderBy: { regNo: "asc" } }),
  ]);
  const busUse = new Map<string, number>();
  for (const t of trips) {
    if (t.trip?.busId && t.trip.status !== "CANCELLED") busUse.set(t.trip.busId, (busUse.get(t.trip.busId) ?? 0) + 1);
  }

  return (
    <>
      <PageTitle title="Trips" sub={`${formatDay(date, "long")} · ${trips.length} departures`}>
        <form className="flex items-center gap-2">
          <Link href={`/admin/trips?date=${addDays(date, -1)}`} className={btnGhost} aria-label="Previous day">
            ←
          </Link>
          <input type="date" name="date" defaultValue={date} className={`${input} w-40`} aria-label="Date" />
          <button className={btnGhost}>Go</button>
          <Link href={`/admin/trips?date=${addDays(date, 1)}`} className={btnGhost} aria-label="Next day">
            →
          </Link>
        </form>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />

      {trips.length === 0 && <Card>No departures run on this day.</Card>}
      <div className="grid gap-3">
        {trips.map((x) => {
          const cancelled = x.trip?.status === "CANCELLED";
          const past = msUntil(x.departAt) < 0;
          return (
            <Card key={x.schedule.id} className={cancelled ? "opacity-80" : ""}>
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
                      href={`/admin/bookings?trip=${x.trip.id}`}
                      className="text-sm font-semibold text-brand-800 hover:underline"
                    >
                      Passenger list
                    </Link>
                  )}
                  {x.trip && !cancelled && (
                    <Link
                      href={`/conductor/${x.trip.id}`}
                      className="text-sm font-semibold text-brand-800 hover:underline"
                    >
                      Boarding
                    </Link>
                  )}
                </div>
              </div>
              {cancelled && x.trip?.note && <p className="mt-2 text-sm text-red-700">Reason: {x.trip.note}</p>}

              {!cancelled && (
                <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
                  <form action={assignBusAction} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="scheduleId" value={x.schedule.id} />
                    <input type="hidden" name="date" value={date} />
                    <label className="grid gap-1 text-xs font-semibold text-slate-600">
                      Bus
                      <select name="busId" defaultValue={x.trip?.busId ?? ""} className={`${input} w-56`}>
                        <option value="">Not assigned</option>
                        {buses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.regNo} · {b.name}
                            {busUse.get(b.id) && b.id !== x.trip?.busId ? " (on another run)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className={btn}>Save</button>
                  </form>
                  {!past && (
                    <details className="sm:ml-auto">
                      <summary className="cursor-pointer list-none text-sm font-semibold text-red-700 hover:underline">
                        Cancel this trip…
                      </summary>
                      <form action={cancelTripAction} className="mt-2 grid gap-2 rounded-xl bg-red-50 p-3 sm:w-96">
                        <input type="hidden" name="scheduleId" value={x.schedule.id} />
                        <input type="hidden" name="date" value={date} />
                        <p className="text-sm text-red-900">
                          All {x.bookings} bookings get a full refund (fare plus Flexi) and an SMS, WhatsApp and email.
                          The trip is taken off sale.
                        </p>
                        <input name="reason" required placeholder="Reason, e.g. bus breakdown" className={input} />
                        <input
                          name="confirm"
                          required
                          placeholder="Type CANCEL to confirm"
                          className={input}
                          autoComplete="off"
                        />
                        <button className={btnDanger}>Cancel trip and refund everyone</button>
                      </form>
                    </details>
                  )}
                </div>
              )}
              {cancelled && x.trip && !past && (
                <form action={reopenTripAction} className="mt-3">
                  <input type="hidden" name="tripId" value={x.trip.id} />
                  <button className={btnGhost}>Put back on sale</button>
                </form>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
