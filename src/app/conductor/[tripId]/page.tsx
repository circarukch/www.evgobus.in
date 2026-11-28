import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { departAction, toggleSeatAction } from "@/app/conductor/actions";
import { ScanPanel } from "@/components/ScanPanel";
import { manifest } from "@/lib/boarding";
import { requireStaff } from "@/lib/staff";
import { formatDay, formatTime, istInstant } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Passenger list", robots: { index: false } };

export default async function TripManifest({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  await requireStaff(["CONDUCTOR", "OPERATOR", "ADMIN"], `/conductor/${tripId}`);
  const m = await manifest(tripId);
  if (!m) notFound();
  const { trip, date } = m;
  const departed = trip.status === "DEPARTED" || trip.status === "COMPLETED";

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <Link href={`/conductor?date=${date}`} className="text-sm font-semibold text-brand-800 hover:underline">
        ← All trips
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-brand-950">
        {formatTime(istInstant(date, trip.schedule.departMinutes))} · {trip.schedule.route.name}
      </h1>
      <p className="text-sm text-slate-600">
        {formatDay(date, "long")} · bus {trip.bus?.regNo ?? "not assigned"}
        {trip.status === "CANCELLED" && <b className="text-red-700"> · trip cancelled</b>}
      </p>

      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-brand-950 p-4 text-white">
        <p className="text-4xl font-extrabold tabular-nums">
          {m.boarded}
          <span className="text-xl text-white/60">/{m.total}</span>
        </p>
        <p className="text-sm leading-tight text-white/80">
          boarded
          <br />
          {m.total - m.boarded} still to board
        </p>
        {!departed && trip.status !== "CANCELLED" && (
          <form action={departAction} className="ml-auto">
            <input type="hidden" name="tripId" value={trip.id} />
            <button className="rounded-xl bg-white/15 px-3 py-2 text-sm font-bold hover:bg-white/25">
              Mark departed
            </button>
          </form>
        )}
      </div>

      {trip.status !== "CANCELLED" && (
        <div className="mt-4">
          <ScanPanel tripId={trip.id} />
        </div>
      )}

      {m.groups.map((g) => (
        <section key={g.stop.id} className="mt-6">
          <h2 className="flex items-baseline justify-between text-sm font-bold uppercase tracking-wide text-slate-500">
            <span>{g.stop.name}</span>
            <span className="tabular-nums">{formatTime(g.at)}</span>
          </h2>
          <ul className="mt-2 divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
            {g.bookings.flatMap((b) =>
              b.seats.map((s) => (
                <li key={s.id} className="flex items-center gap-3 p-3">
                  <span className="w-10 shrink-0 text-center text-lg font-extrabold tabular-nums text-brand-950">
                    {s.seatCode}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {s.passengerName}{" "}
                      <span className="font-normal text-slate-500">
                        {s.passengerGender}/{s.passengerAge}
                      </span>
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {b.pnr} · to {m.dropName(b.toSeq)} ·{" "}
                      <a href={`tel:+91${b.contactPhone}`} className="text-brand-800">
                        {b.contactPhone}
                      </a>
                    </span>
                  </span>
                  <form action={toggleSeatAction}>
                    <input type="hidden" name="seatId" value={s.id} />
                    <button
                      aria-label={`${s.boardedAt ? "Undo boarding for" : "Board"} seat ${s.seatCode}`}
                      className={`min-h-11 min-w-20 rounded-xl px-3 text-sm font-bold ${
                        s.boardedAt ? "bg-leaf-50 text-leaf-700 ring-1 ring-leaf-400" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.boardedAt ? "✓ On" : "Board"}
                    </button>
                  </form>
                </li>
              )),
            )}
          </ul>
        </section>
      ))}
      {m.total === 0 && <p className="mt-6 text-slate-600">No passengers booked on this trip.</p>}
    </div>
  );
}
