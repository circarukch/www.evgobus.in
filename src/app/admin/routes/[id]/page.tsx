import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fareFormulaAction, toggleRouteAction, updateFaresAction, updateRouteStopsAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, Table, btn, btnGhost, input, label, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/staff";
import { formatClock } from "@/lib/time";

export const metadata: Metadata = { title: "Route" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const num = `${input} w-20 tabular-nums`;

export default async function RoutePage({ params, searchParams }: Props) {
  const { id } = await params;
  await requireAdmin(`/admin/routes/${id}`);
  const sp = await searchParams;
  const route = await db.route.findUnique({
    where: { id },
    include: {
      stops: { include: { stop: true }, orderBy: { sequence: "asc" } },
      fares: { where: { seatClass: "STANDARD" } },
      schedules: { where: { active: true }, orderBy: { departMinutes: "asc" }, take: 1 },
    },
  });
  if (!route) notFound();
  const fare = new Map(route.fares.map((f) => [`${f.fromStopId}_${f.toStopId}`, f.amountPaise]));
  const boards = route.stops.filter((s) => s.canBoard);
  const drops = route.stops.filter((s) => s.canDrop);
  const first = route.schedules[0]?.departMinutes;

  return (
    <>
      <PageTitle title={route.name} sub={`${route.code} · ${route.distanceKm} km · ${route.stops.length} stops`}>
        <div className="flex items-center gap-2">
          {route.active ? <Pill tone="green">Live</Pill> : <Pill>Paused</Pill>}
          <form action={toggleRouteAction}>
            <input type="hidden" name="routeId" value={route.id} />
            <button className={btnGhost}>{route.active ? "Pause route" : "Make live"}</button>
          </form>
        </div>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />
      <p className="mb-4 text-sm">
        <Link href="/admin/routes" className="font-semibold text-brand-800 hover:underline">
          ← All routes
        </Link>
      </p>

      <Card title="Timetable">
        <form action={updateRouteStopsAction}>
          <input type="hidden" name="routeId" value={route.id} />
          <Table head={["#", "Stop", "Min from start", "Halt", "Km", "Board", "Drop"]}>
            {route.stops.map((rs) => (
              <tr key={rs.id}>
                <td className={td}>{rs.sequence}</td>
                <td className={td}>
                  <b>{rs.stop.name}</b>
                  <p className="text-xs text-slate-500">
                    {rs.stop.city}
                    {first !== undefined && ` · e.g. ${formatClock(first + rs.offsetMinutes)} on the first run`}
                  </p>
                </td>
                <td className={td}>
                  <input
                    name={`offset_${rs.id}`}
                    defaultValue={rs.offsetMinutes}
                    inputMode="numeric"
                    className={num}
                    aria-label={`Minutes to ${rs.stop.name}`}
                  />
                </td>
                <td className={td}>
                  <input
                    name={`halt_${rs.id}`}
                    defaultValue={rs.haltMinutes}
                    inputMode="numeric"
                    className={num}
                    aria-label={`Halt at ${rs.stop.name}`}
                  />
                </td>
                <td className={td}>
                  <input
                    name={`km_${rs.id}`}
                    defaultValue={rs.distanceKm}
                    inputMode="numeric"
                    className={num}
                    aria-label={`Km to ${rs.stop.name}`}
                  />
                </td>
                <td className={td}>
                  <input
                    type="checkbox"
                    name={`board_${rs.id}`}
                    defaultChecked={rs.canBoard}
                    aria-label={`Boarding at ${rs.stop.name}`}
                    className="size-5"
                  />
                </td>
                <td className={td}>
                  <input
                    type="checkbox"
                    name={`drop_${rs.id}`}
                    defaultChecked={rs.canDrop}
                    aria-label={`Dropping at ${rs.stop.name}`}
                    className="size-5"
                  />
                </td>
              </tr>
            ))}
          </Table>
          <button className={`${btn} mt-3`}>Save timetable</button>
        </form>
      </Card>

      <Card title="Fare chart (₹, per seat)" className="mt-5">
        <form action={fareFormulaAction} className="mb-4 flex flex-wrap items-end gap-2 rounded-xl bg-brand-50 p-3">
          <input type="hidden" name="routeId" value={route.id} />
          <label className={label}>
            ₹ per km
            <input name="perKm" defaultValue="2.2" inputMode="decimal" className={`${input} w-24`} />
          </label>
          <label className={label}>
            Minimum ₹
            <input name="min" defaultValue="150" inputMode="numeric" className={`${input} w-24`} />
          </label>
          <button className={btnGhost}>Recalculate all fares</button>
          <p className="w-full text-xs text-slate-600">Rounded to the nearest ₹10. Replaces every fare below.</p>
        </form>

        <form action={updateFaresAction}>
          <input type="hidden" name="routeId" value={route.id} />
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <table className="text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-white px-2 py-1 text-left text-xs text-slate-500">From ↓ To →</th>
                  {drops.map((d) => (
                    <th key={d.id} className="px-1 py-1 text-xs font-semibold text-slate-600">
                      <span className="block w-20 truncate" title={d.stop.name}>
                        {d.stop.name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {boards.map((b) => (
                  <tr key={b.id}>
                    <th className="sticky left-0 bg-white px-2 py-1 text-left text-xs font-semibold text-slate-600">
                      {b.stop.name}
                    </th>
                    {drops.map((d) => (
                      <td key={d.id} className="px-1 py-1">
                        {d.sequence > b.sequence ? (
                          <input
                            name={`fare_${b.stopId}_${d.stopId}`}
                            defaultValue={
                              fare.has(`${b.stopId}_${d.stopId}`) ? fare.get(`${b.stopId}_${d.stopId}`)! / 100 : ""
                            }
                            inputMode="numeric"
                            aria-label={`Fare ${b.stop.name} to ${d.stop.name}`}
                            className="h-9 w-20 rounded-lg border-0 bg-white px-2 text-right tabular-nums ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-700"
                          />
                        ) : (
                          <span className="block w-20 text-center text-slate-300">·</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">Leave a box empty to stop selling that pair.</p>
          <button className={`${btn} mt-3`}>Save fares</button>
        </form>
      </Card>
    </>
  );
}
