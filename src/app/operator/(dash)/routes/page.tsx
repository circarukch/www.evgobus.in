import type { Metadata } from "next";
import Link from "next/link";
import { createRouteAction } from "@/app/operator/actions";
import { Card, Flash, PageTitle, Pill, btn, input, label } from "@/components/admin/ui";
import { StopPicker } from "@/components/operator/StopPicker";
import { db } from "@/lib/db";
import { requireOperator } from "@/lib/operators";

export const metadata: Metadata = { title: "Routes & fares" };

export default async function OperatorRoutes({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { operatorId } = await requireOperator("/operator/routes");
  const sp = await searchParams;
  const [routes, stops] = await Promise.all([
    db.route.findMany({
      where: { operatorId },
      include: {
        stops: { include: { stop: true }, orderBy: { sequence: "asc" } },
        _count: { select: { fares: true, schedules: true } },
      },
      orderBy: { code: "asc" },
    }),
    db.stop.findMany({
      orderBy: [{ city: "asc" }, { name: "asc" }],
      select: { id: true, name: true, city: true, landmark: true },
    }),
  ]);

  return (
    <>
      <PageTitle title="Routes & fares" sub="Your routes, their pickup and drop points, timings and fares." />
      <Flash ok={sp.ok} error={sp.error} />

      <div className="grid gap-3 md:grid-cols-2">
        {routes.map((r) => (
          <Link
            key={r.id}
            href={`/operator/routes/${r.id}`}
            className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 hover:ring-brand-700"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-extrabold text-brand-950">{r.name}</p>
                <p className="text-xs font-semibold text-slate-500">
                  {r.code} · {r.distanceKm} km · {r.stops.length} points · {r._count.schedules} departures
                </p>
              </div>
              {r.active ? <Pill tone="green">On</Pill> : <Pill>Paused</Pill>}
            </div>
            <p className="mt-2 line-clamp-2 text-sm text-slate-600">{r.stops.map((s) => s.stop.name).join(" → ")}</p>
          </Link>
        ))}
        {routes.length === 0 && <Card>No routes yet. Create your first one below.</Card>}
      </div>

      <Card title="Create a route" className="mt-5">
        <form action={createRouteAction} className="grid gap-3">
          <div className="grid gap-3 md:grid-cols-2">
            <StopPicker prefix="from" title="First stop (where the bus starts)" stops={stops} />
            <StopPicker prefix="to" title="Last stop (where the bus ends)" stops={stops} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <label className={label}>
              Route code
              <input name="code" required placeholder="VJA-VSKP" className={input} />
            </label>
            <label className={label}>
              Journey time (minutes)
              <input name="minutes" required inputMode="numeric" placeholder="360" className={input} />
            </label>
            <label className={label}>
              Distance (km)
              <input name="km" required inputMode="numeric" placeholder="350" className={input} />
            </label>
            <label className={label}>
              Fare ₹ per km
              <input name="perKm" defaultValue="2" inputMode="decimal" className={input} />
            </label>
            <label className={label}>
              Minimum fare ₹
              <input name="min" defaultValue="100" inputMode="numeric" className={input} />
            </label>
          </div>
          <p className="text-xs text-slate-500">
            Next you&apos;ll add the pickup and drop points in between, with their times. You can change fares pair by
            pair afterwards.
          </p>
          <button className={`${btn} w-fit`}>Create route</button>
        </form>
      </Card>
    </>
  );
}
