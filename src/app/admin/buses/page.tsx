import type { Metadata } from "next";
import { createBusAction, toggleBusAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, Table, btn, btnGhost, input, label, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatDay, istDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Buses" };

export default async function BusesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  const today = new Date(`${istDateString()}T00:00:00Z`);
  const [buses, layouts] = await Promise.all([
    db.bus.findMany({
      include: {
        layout: true,
        operator: { select: { name: true } },
        trips: {
          where: { serviceDate: { gte: today }, status: { not: "CANCELLED" } },
          orderBy: { serviceDate: "asc" },
          take: 1,
          include: { schedule: true },
        },
        _count: { select: { trips: { where: { serviceDate: { gte: today }, status: { not: "CANCELLED" } } } } },
      },
      orderBy: { regNo: "asc" },
    }),
    db.seatLayout.findMany({ where: { OR: [{ operatorId: null }, { operatorId: "evgo" }] }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageTitle title="Buses" sub={`${buses.filter((b) => b.active).length} in service`} />
      <Flash ok={sp.ok} error={sp.error} />

      <Card>
        <Table head={["Bus", "Coach", "Battery", "Next run", "Status", ""]}>
          {buses.map((b) => (
            <tr key={b.id}>
              <td className={td}>
                <b className="font-mono">{b.regNo}</b>
                <p className="text-xs text-slate-500">
                  {b.name} · {b.operator.name}
                </p>
              </td>
              <td className={td}>{b.layout.name}</td>
              <td className={td}>
                {b.batteryKwh ? `${b.batteryKwh} kWh` : "—"}
                {b.rangeKm ? <p className="text-xs text-slate-500">{b.rangeKm} km range</p> : null}
              </td>
              <td className={td}>
                {b.trips[0] ? (
                  <>
                    {formatDay(b.trips[0].serviceDate.toISOString().slice(0, 10))} · {b.trips[0].schedule.label}
                    <p className="text-xs text-slate-500">{b._count.trips} upcoming runs</p>
                  </>
                ) : (
                  <span className="text-slate-500">None assigned</span>
                )}
              </td>
              <td className={td}>{b.active ? <Pill tone="green">In service</Pill> : <Pill>Off road</Pill>}</td>
              <td className={td}>
                <form action={toggleBusAction}>
                  <input type="hidden" name="busId" value={b.id} />
                  <button className={btnGhost}>{b.active ? "Take off road" : "Back in service"}</button>
                </form>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="Add a bus" className="mt-5">
        <form action={createBusAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={label}>
            Registration
            <input name="regNo" required placeholder="AP39EV0005" className={input} />
          </label>
          <label className={label}>
            Fleet name
            <input name="name" placeholder="EVGO 05" className={input} />
          </label>
          <label className={label}>
            Coach
            <select name="layoutId" required className={input}>
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Battery (kWh)
            <input name="batteryKwh" inputMode="numeric" placeholder="422" className={input} />
          </label>
          <label className={label}>
            Range (km)
            <input name="rangeKm" inputMode="numeric" placeholder="400" className={input} />
          </label>
          <label className={label}>
            Amenities, comma separated
            <input
              name="amenities"
              defaultValue="AC, USB charging, Reading light, Water bottle, Live tracking"
              className={input}
            />
          </label>
          <button className={`${btn} sm:w-fit`}>Add bus</button>
        </form>
      </Card>
    </>
  );
}
