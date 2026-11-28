import type { Metadata } from "next";
import Link from "next/link";
import {
  addPointAction,
  fareFormulaAction,
  removePointAction,
  toggleRouteAction,
  updateFaresAction,
  updateTimingsAction,
} from "@/app/operator/actions";
import { Card, Flash, PageTitle, Pill, btn, btnGhost, input, label } from "@/components/admin/ui";
import { StopPicker } from "@/components/operator/StopPicker";
import { db } from "@/lib/db";
import { ownRoute, requireOperator } from "@/lib/operators";
import { formatClock } from "@/lib/time";

export const metadata: Metadata = { title: "Route" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

const num = `${input} tabular-nums`;
const check = "flex items-center gap-2 text-xs font-semibold text-slate-600";

export default async function OperatorRoute({ params, searchParams }: Props) {
  const { id } = await params;
  const { operatorId } = await requireOperator(`/operator/routes/${id}`);
  await ownRoute(operatorId, id);
  const sp = await searchParams;
  const [route, allStops] = await Promise.all([
    db.route.findUniqueOrThrow({
      where: { id },
      include: {
        stops: { include: { stop: true }, orderBy: { sequence: "asc" } },
        fares: { where: { seatClass: "STANDARD" } },
        schedules: { where: { active: true }, orderBy: { departMinutes: "asc" }, take: 1 },
      },
    }),
    db.stop.findMany({
      orderBy: [{ city: "asc" }, { name: "asc" }],
      select: { id: true, name: true, city: true, landmark: true },
    }),
  ]);
  const onRoute = new Set(route.stops.map((s) => s.stopId));
  const fare = new Map(route.fares.map((f) => [`${f.fromStopId}_${f.toStopId}`, f.amountPaise]));
  const boards = route.stops.filter((s) => s.canBoard);
  const drops = route.stops.filter((s) => s.canDrop);
  const first = route.schedules[0]?.departMinutes;
  const last = route.stops[route.stops.length - 1];

  return (
    <>
      <PageTitle title={route.name} sub={`${route.code} · ${route.distanceKm} km · ${route.stops.length} points`}>
        <div className="flex items-center gap-2">
          {route.active ? <Pill tone="green">On sale</Pill> : <Pill>Paused</Pill>}
          <form action={toggleRouteAction}>
            <input type="hidden" name="routeId" value={route.id} />
            <button className={btnGhost}>{route.active ? "Pause route" : "Switch on"}</button>
          </form>
        </div>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />
      <p className="mb-4 text-sm">
        <Link href="/operator/routes" className="font-semibold text-brand-800 hover:underline">
          ← All routes
        </Link>
      </p>

      <Card title="Pickup and drop points">
        <p className="-mt-1 mb-3 text-sm text-slate-600">
          Times are minutes after the bus leaves the first stop
          {first !== undefined ? `, shown as clock times for the ${formatClock(first)} departure` : ""}. Untick Board or
          Drop to stop selling a point without removing it.
        </p>
        <form action={updateTimingsAction}>
          <input type="hidden" name="routeId" value={route.id} />
          <ol className="grid gap-2">
            {route.stops.map((rs) => (
              <li
                key={rs.id}
                className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-[minmax(0,1fr)_6rem_5rem_5rem_auto] sm:items-center"
              >
                <div className="col-span-2 flex min-w-0 items-start gap-2 sm:col-span-1">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-900 text-xs font-bold text-white">
                    {rs.sequence}
                  </span>
                  <span className="min-w-0">
                    <b className="block truncate">{rs.stop.name}</b>
                    <span className="block truncate text-xs text-slate-500">
                      {rs.stop.city}
                      {rs.stop.landmark ? ` · ${rs.stop.landmark}` : ""}
                      {first !== undefined && ` · ${formatClock((first + rs.offsetMinutes) % 1440)}`}
                    </span>
                  </span>
                </div>
                <label className={label}>
                  Minutes
                  <input
                    name={`offset_${rs.id}`}
                    defaultValue={rs.offsetMinutes}
                    inputMode="numeric"
                    className={num}
                    disabled={rs.sequence === 1}
                  />
                </label>
                <label className={label}>
                  Halt
                  <input name={`halt_${rs.id}`} defaultValue={rs.haltMinutes} inputMode="numeric" className={num} />
                </label>
                <label className={label}>
                  Km
                  <input
                    name={`km_${rs.id}`}
                    defaultValue={rs.distanceKm}
                    inputMode="numeric"
                    className={num}
                    disabled={rs.sequence === 1}
                  />
                </label>
                <div className="col-span-2 flex flex-wrap items-center gap-3 sm:col-span-1">
                  <label className={check}>
                    <input type="checkbox" name={`board_${rs.id}`} defaultChecked={rs.canBoard} className="size-5" />
                    Board
                  </label>
                  <label className={check}>
                    <input type="checkbox" name={`drop_${rs.id}`} defaultChecked={rs.canDrop} className="size-5" />
                    Drop
                  </label>
                  {rs.sequence > 1 && (
                    <button form={`rm-${rs.id}`} className="text-xs font-semibold text-red-700 hover:underline">
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <button className={`${btn} mt-3`}>Save times</button>
        </form>
        {/* Separate forms so each Remove button posts only its own point. */}
        {route.stops.map((rs) => (
          <form key={rs.id} id={`rm-${rs.id}`} action={removePointAction} hidden>
            <input type="hidden" name="routeId" value={route.id} />
            <input type="hidden" name="routeStopId" value={rs.id} />
          </form>
        ))}
      </Card>

      <Card title="Add a pickup or drop point" className="mt-5">
        <form action={addPointAction} className="grid gap-3">
          <input type="hidden" name="routeId" value={route.id} />
          <StopPicker prefix="p" title="Point" stops={allStops.filter((s) => !onRoute.has(s.id))} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className={`${label} col-span-2 md:col-span-1`}>
              Comes after
              <select name="after" defaultValue={Math.max(1, route.stops.length - 1)} className={input}>
                {route.stops.map((rs) => (
                  <option key={rs.id} value={rs.sequence}>
                    {rs.sequence}. {rs.stop.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              Minutes from start
              <input name="offset" required inputMode="numeric" className={num} />
            </label>
            <label className={label}>
              Km from start
              <input name="km" required inputMode="numeric" className={num} />
            </label>
            <label className={label}>
              Halt (minutes)
              <input name="halt" defaultValue="0" inputMode="numeric" className={num} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className={check}>
              <input type="checkbox" name="board" defaultChecked className="size-5" /> Passengers can board here
            </label>
            <label className={check}>
              <input type="checkbox" name="drop" defaultChecked className="size-5" /> Passengers can get off here
            </label>
          </div>
          <p className="text-xs text-slate-500">
            Last stop is {last.stop.name} at {last.offsetMinutes} minutes, {last.distanceKm} km. Existing bookings stay
            correct when you add a point.
          </p>
          <button className={`${btn} w-fit`}>Add point</button>
        </form>
      </Card>

      <Card title="Fare chart (₹ per seat)" className="mt-5">
        <div id="fares" />
        <form action={fareFormulaAction} className="mb-4 flex flex-wrap items-end gap-2 rounded-xl bg-brand-50 p-3">
          <input type="hidden" name="routeId" value={route.id} />
          <label className={label}>
            ₹ per km
            <input name="perKm" defaultValue="2" inputMode="decimal" className={`${input} w-24`} />
          </label>
          <label className={label}>
            Minimum ₹
            <input name="min" defaultValue="100" inputMode="numeric" className={`${input} w-24`} />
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
                  <th className="sticky left-0 z-10 bg-white px-2 py-1 text-left text-xs text-slate-500">
                    From ↓ To →
                  </th>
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
                    <th className="sticky left-0 z-10 max-w-28 truncate bg-white px-2 py-1 text-left text-xs font-semibold text-slate-600">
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
