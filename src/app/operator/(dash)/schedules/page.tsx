import type { Metadata } from "next";
import Link from "next/link";
import { createScheduleAction, updateScheduleAction } from "@/app/operator/actions";
import { Card, Flash, PageTitle, Pill, btn, btnGhost, input, label } from "@/components/admin/ui";
import { DayPicker } from "@/components/operator/DayPicker";
import { db } from "@/lib/db";
import { requireOperator, usableLayoutsWhere } from "@/lib/operators";
import { formatClock, istDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Schedules" };

export default async function OperatorSchedules({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { operatorId } = await requireOperator("/operator/schedules");
  const sp = await searchParams;
  const [routes, layouts] = await Promise.all([
    db.route.findMany({
      where: { operatorId },
      include: { schedules: { include: { layout: true }, orderBy: { departMinutes: "asc" } } },
      orderBy: { code: "asc" },
    }),
    db.seatLayout.findMany({
      where: usableLayoutsWhere(operatorId),
      orderBy: [{ operatorId: "asc" }, { name: "asc" }],
    }),
  ]);

  return (
    <>
      <PageTitle title="Schedules" sub="Regular departure times for each route." />
      <Flash ok={sp.ok} error={sp.error} />

      {routes.length === 0 ? (
        <Card>
          Create a route first.{" "}
          <Link href="/operator/routes" className="font-semibold text-brand-800 hover:underline">
            Go to routes
          </Link>
        </Card>
      ) : (
        <Card title="Add a departure" className="mb-5">
          <form action={createScheduleAction} className="grid gap-3 md:grid-cols-3 md:items-end">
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
              <input type="time" name="time" required className={input} />
            </label>
            <label className={label}>
              Seat layout
              <select name="layoutId" className={input}>
                {layouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · {l.seatCount} seats{l.operatorId ? "" : " (EVGO template)"}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-1 text-xs font-semibold text-slate-600 md:col-span-3">
              Runs on
              <DayPicker selected={[1, 2, 3, 4, 5, 6, 7]} />
            </div>
            <label className={label}>
              From
              <input type="date" name="validFrom" required defaultValue={istDateString()} className={input} />
            </label>
            <label className={label}>
              Until (optional)
              <input type="date" name="validTo" className={input} />
            </label>
            <button className={`${btn} md:w-fit`}>Add departure</button>
          </form>
        </Card>
      )}

      <div className="grid gap-5">
        {routes.map((r) => (
          <Card key={r.id} title={`${r.name} · ${r.schedules.filter((s) => s.active).length} on sale`}>
            {r.schedules.length === 0 && <p className="text-sm text-slate-500">No departures yet.</p>}
            <ul className="divide-y divide-slate-100">
              {r.schedules.map((s) => (
                <li key={s.id} className="py-3">
                  <form action={updateScheduleAction} className="flex flex-wrap items-center gap-3">
                    <input type="hidden" name="scheduleId" value={s.id} />
                    <span className="w-16 text-lg font-extrabold tabular-nums text-brand-950">
                      {formatClock(s.departMinutes)}
                    </span>
                    {s.active ? <Pill tone="green">On sale</Pill> : <Pill>Paused</Pill>}
                    <span className="text-xs text-slate-500">
                      {s.layout.name} · {s.layout.seatCount} seats
                    </span>
                    <div className="w-full sm:w-auto">
                      <DayPicker selected={s.daysOfWeek} />
                    </div>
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
                    <span className="flex gap-2 sm:ml-auto">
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
