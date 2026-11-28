import type { Metadata } from "next";
import Link from "next/link";
import { createBusAction, deleteLayoutAction, toggleBusAction } from "@/app/operator/actions";
import { Card, Flash, PageTitle, Pill, btn, btnGhost, input, label } from "@/components/admin/ui";
import { LayoutPreview } from "@/components/operator/LayoutPreview";
import { db } from "@/lib/db";
import { requireOperator, usableLayoutsWhere } from "@/lib/operators";
import type { SeatMap } from "@/lib/trips";

export const metadata: Metadata = { title: "Buses & seats" };

const AMENITIES = [
  "AC",
  "USB charging",
  "Wi-Fi",
  "Water bottle",
  "Blanket",
  "Reading light",
  "CCTV",
  "Live tracking",
  "Washroom",
];

export default async function OperatorBuses({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { operatorId } = await requireOperator("/operator/buses");
  const sp = await searchParams;
  const [buses, layouts] = await Promise.all([
    db.bus.findMany({
      where: { operatorId },
      include: { layout: true },
      orderBy: [{ active: "desc" }, { regNo: "asc" }],
    }),
    db.seatLayout.findMany({
      where: usableLayoutsWhere(operatorId),
      include: { _count: { select: { buses: true, schedules: true } } },
      orderBy: [{ operatorId: "asc" }, { createdAt: "desc" }],
    }),
  ]);

  return (
    <>
      <PageTitle title="Buses & seats" sub="Your fleet and the seat maps customers pick from.">
        <Link href="/operator/buses/layouts/new" className={btn}>
          + Draw a seat layout
        </Link>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />

      <Card title={`Your buses · ${buses.filter((b) => b.active).length} in service`}>
        {buses.length === 0 && <p className="text-sm text-slate-500">No buses yet. Add one below.</p>}
        <ul className="grid gap-3 md:grid-cols-2">
          {buses.map((b) => (
            <li
              key={b.id}
              className={`rounded-xl p-3 ring-1 ring-slate-200 ${b.active ? "bg-white" : "bg-slate-50 opacity-70"}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-base font-extrabold text-brand-950">{b.regNo}</p>
                  <p className="text-sm text-slate-600">{b.name}</p>
                </div>
                {b.active ? <Pill tone="green">In service</Pill> : <Pill>Out of service</Pill>}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {b.layout.name} · {b.layout.seatCount} seats
                {b.batteryKwh ? ` · ${b.batteryKwh} kWh` : ""}
                {b.rangeKm ? ` · ${b.rangeKm} km range` : ""}
              </p>
              {b.amenities.length > 0 && <p className="mt-1 text-xs text-slate-500">{b.amenities.join(" · ")}</p>}
              <form action={toggleBusAction} className="mt-2">
                <input type="hidden" name="busId" value={b.id} />
                <button className="text-xs font-semibold text-brand-800 hover:underline">
                  {b.active ? "Take out of service" : "Put back in service"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Add a bus" className="mt-5">
        <form action={createBusAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={label}>
            Registration number
            <input name="regNo" required placeholder="AP39EV0005" className={`${input} uppercase`} />
          </label>
          <label className={label}>
            Name (optional)
            <input name="name" placeholder="e.g. Coach 5" className={input} />
          </label>
          <label className={label}>
            Seat layout
            <select name="layoutId" required className={input}>
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} · {l.seatCount} seats{l.operatorId ? "" : " (EVGO template)"}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Battery (kWh, for EVs)
            <input name="batteryKwh" inputMode="numeric" className={input} />
          </label>
          <label className={label}>
            Range (km)
            <input name="rangeKm" inputMode="numeric" className={input} />
          </label>
          <fieldset className="grid gap-1 sm:col-span-2 lg:col-span-3">
            <legend className="mb-1 text-xs font-semibold text-slate-600">Amenities</legend>
            <div className="flex flex-wrap gap-1">
              {AMENITIES.map((a) => (
                <label
                  key={a}
                  className="flex min-h-9 cursor-pointer items-center rounded-lg bg-slate-50 px-2.5 text-xs font-semibold ring-1 ring-slate-200 has-checked:bg-brand-900 has-checked:text-white"
                >
                  <input
                    type="checkbox"
                    name="amenities"
                    value={a}
                    defaultChecked={a === "AC" || a === "USB charging"}
                    className="sr-only"
                  />
                  {a}
                </label>
              ))}
            </div>
          </fieldset>
          <button className={`${btn} w-fit`}>Add bus</button>
        </form>
      </Card>

      <Card title="Seat layouts" className="mt-5">
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {layouts.map((l) => (
            <li key={l.id} className="rounded-xl p-3 ring-1 ring-slate-200">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-brand-950">{l.name}</p>
                  <p className="text-xs text-slate-500">
                    {l.seatCount} seats · {l._count.buses} buses · {l._count.schedules} departures
                    {l.operatorId ? "" : " · EVGO template"}
                  </p>
                </div>
                {l.operatorId && l._count.buses === 0 && l._count.schedules === 0 && (
                  <form action={deleteLayoutAction}>
                    <input type="hidden" name="layoutId" value={l.id} />
                    <button className="text-xs font-semibold text-red-700 hover:underline">Delete</button>
                  </form>
                )}
              </div>
              <LayoutPreview map={l.map as unknown as SeatMap} compact />
            </li>
          ))}
        </ul>
        <Link href="/operator/buses/layouts/new" className={`${btnGhost} mt-3`}>
          + Draw a seat layout
        </Link>
      </Card>
    </>
  );
}
