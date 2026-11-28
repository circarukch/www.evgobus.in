import type { Metadata } from "next";
import Link from "next/link";
import { dayTrips } from "@/lib/admin-data";
import { requireStaff } from "@/lib/staff";
import { addDays, formatDay, formatTime, istDateString, isValidDateString, msUntil } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Conductor", robots: { index: false } };

export default async function ConductorHome({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireStaff(["CONDUCTOR", "OPERATOR", "ADMIN"], "/conductor");
  const { date: d } = await searchParams;
  const date = isValidDateString(d) ? d : istDateString();
  const trips = (await dayTrips(date)).filter((t) => t.trip && t.trip.status !== "CANCELLED");

  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <h1 className="text-2xl font-extrabold text-brand-950">Boarding</h1>
      <div className="mt-3 flex items-center gap-2 text-sm font-semibold">
        <Link
          href={`/conductor?date=${addDays(date, -1)}`}
          className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200"
        >
          ←
        </Link>
        <span className="flex-1 text-center">{formatDay(date, "long")}</span>
        <Link
          href={`/conductor?date=${addDays(date, 1)}`}
          className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200"
        >
          →
        </Link>
      </div>
      {trips.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-white p-4 text-slate-600 ring-1 ring-slate-900/5">
          No booked trips on this day.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {trips.map((t) => {
            const gone = msUntil(t.departAt) < -12 * 3_600_000;
            return (
              <li key={t.schedule.id}>
                <Link
                  href={`/conductor/${t.trip!.id}`}
                  className={`block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 hover:ring-brand-800/40 ${gone ? "opacity-60" : ""}`}
                >
                  <p className="text-lg font-extrabold text-brand-950">
                    {formatTime(t.departAt)} · {t.route.name}
                  </p>
                  <p className="text-sm text-slate-600">
                    {t.seatsSold} passengers · bus {t.trip!.bus?.regNo ?? "not assigned"}
                    {t.trip!.status === "DEPARTED" && " · departed"}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
