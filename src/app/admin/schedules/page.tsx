import type { Metadata } from "next";
import { createScheduleAction, updateScheduleAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, btn, btnGhost, input, label } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatClock, istDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Schedules" };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function DayPicker({ selected }: { selected: number[] }) {
  return (
    <fieldset className="flex flex-wrap gap-1">
      <legend className="sr-only">Days</legend>
      {DAYS.map((d, i) => (
        <label
          key={d}
          className="flex cursor-pointer items-center gap-1 rounded-lg bg-slate-50 px-2 py-1 text-xs font-semibold ring-1 ring-slate-200 has-checked:bg-brand-900 has-checked:text-white"
        >
          <input
            type="checkbox"
            name="days"
            value={i + 1}
            defaultChecked={selected.includes(i + 1)}
            className="sr-only"
          />
          {d}
        </label>
      ))}
    </fieldset>
  );
}

export default async function SchedulesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const [routes, layouts] = await Promise.all([
    db.route.findMany({
      include: { schedules: { include: { layout: true }, orderBy: { departMinutes: "asc" } } },
      orderBy: { code: "asc" },
    }),
    db.seatLayout.findMany({ where: { OR: [{ operatorId: null }, { operatorId: "evgo" }] }, orderBy: { name: "asc" } }),
  ]);

  return (
    <>
      <PageTitle title="Schedules" sub="Regular departures. Changes apply to dates not yet booked." />
      <Flash ok={sp.ok} error={sp.error} />

      <Card title="Add a departure" className="mb-5">
        <form action={createScheduleAction} className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
          <label className={label}>
            Route
            <select name="routeId" required className={input}>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.code})
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Leaves first stop at
            <input type="time" name="time" required className={`${input} w-32`} />
          </label>
          <label className={label}>
            Coach
            <select name="layoutId" className={input}>
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-1 text-xs font-semibold text-slate-600">
            Runs on
            <DayPicker selected={[1, 2, 3, 4, 5, 6, 7]} />
          </div>
          <label className={label}>
            From
            <input type="date" name="validFrom" required defaultValue={istDateString()} className={`${input} w-40`} />
          </label>
          <label className={label}>
            Until (optional)
            <input type="date" name="validTo" className={`${input} w-40`} />
          </label>
          <button className={`${btn} md:col-span-3 md:w-fit`}>Add departure</button>
        </form>
      </Card>

      <div className="grid gap-5">
        {routes.map((r) => (
          <Card key={r.id} title={`${r.name} · ${r.schedules.filter((s) => s.active).length} on sale`}>
            <ul className="divide-y divide-slate-100">
              {r.schedules.map((s) => (
                <li key={s.id} className="py-3">
                  <form action={updateScheduleAction} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="scheduleId" value={s.id} />
                    <span className="w-16 text-lg font-extrabold tabular-nums text-brand-950">
                      {formatClock(s.departMinutes)}
                    </span>
                    {s.active ? <Pill tone="green">On sale</Pill> : <Pill>Paused</Pill>}
                    <DayPicker selected={s.daysOfWeek} />
                    <label className="flex items-center gap-1 text-xs text-slate-600">
                      until
                      <input
                        type="date"
                        name="validTo"
                        defaultValue={s.validTo?.toISOString().slice(0, 10) ?? ""}
                        className={`${input} w-40`}
                        aria-label="Runs until"
                      />
                    </label>
                    <span className="text-xs text-slate-500">{s.layout.seatCount} seats</span>
                    <span className="ml-auto flex gap-2">
                      <button className={btnGhost}>Save</button>
                      <button name="toggle" value="1" className={btnGhost}>
                        {s.active ? "Pause" : "Resume"}
                      </button>
                    </span>
                  </form>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </>
  );
}
