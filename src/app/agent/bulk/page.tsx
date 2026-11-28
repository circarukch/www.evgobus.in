import type { Metadata } from "next";
import Link from "next/link";
import { BulkBooker } from "@/components/agent/BulkBooker";
import { Card, PageTitle, btn, btnGhost, input, label } from "@/components/admin/ui";
import { MAX_BULK_SEATS, requireAgentPage } from "@/lib/agent";
import { formatPaise } from "@/lib/money";
import { listPlaces, parsePlace, searchTrips } from "@/lib/search";
import { addDays, formatDay, formatDuration, formatTime, istDateString, isValidDateString } from "@/lib/time";
import { getTripContext } from "@/lib/trips";

export const metadata: Metadata = { title: "Bulk booking" };

type SP = Promise<Record<string, string | undefined>>;

export default async function BulkPage({ searchParams }: { searchParams: SP }) {
  const { agent } = await requireAgentPage("/agent/bulk");
  const sp = await searchParams;
  const today = istDateString();
  const date = isValidDateString(sp.date) && sp.date >= today ? sp.date : today;

  // Step 2: a bus is chosen.
  if (sp.scheduleId) {
    const ctx = await getTripContext(sp.scheduleId, date, sp.from, sp.to);
    const back = `/agent/bulk?${new URLSearchParams({ from: sp.sfrom ?? "", to: sp.sto ?? "", date })}`;
    if (!ctx || !ctx.bookingOpen) {
      return (
        <>
          <PageTitle title="Bulk booking" />
          <Card>
            This bus is no longer open for booking.{" "}
            <Link href={back} className="font-semibold text-brand-800 hover:underline">
              Pick another
            </Link>
          </Card>
        </>
      );
    }
    return (
      <>
        <PageTitle
          title={`${formatTime(ctx.board.at)} ${ctx.board.name} → ${ctx.drop.name}`}
          sub={`${formatDay(date, "long")} · ${ctx.routeName} · ${formatPaise(ctx.farePaise)} per seat`}
        >
          <Link href={back} className={btnGhost}>
            ← Change bus
          </Link>
        </PageTitle>
        <BulkBooker
          scheduleId={ctx.schedule.id}
          serviceDate={date}
          from={ctx.board.slug}
          to={ctx.drop.slug}
          seatMap={ctx.seatMap}
          taken={ctx.taken}
          farePaise={ctx.farePaise}
          commissionBps={agent.commissionBps}
          availablePaise={agent.balancePaise + agent.creditLimitPaise}
          maxSeats={MAX_BULK_SEATS}
        />
      </>
    );
  }

  // Step 1: find a bus.
  const places = await listPlaces();
  const from = parsePlace(sp.from);
  const to = parsePlace(sp.to);
  const result = from && to ? await searchTrips({ from, to, date, mode: "depart", time: null }) : null;
  const need = Math.max(1, Number(sp.seats) || 1);

  return (
    <>
      <PageTitle
        title="Bulk booking"
        sub={`Groups, corporate and event travel: up to ${MAX_BULK_SEATS} seats on one ticket.`}
      />
      <Card>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto] lg:items-end">
          <label className={label}>
            From
            <select name="from" defaultValue={sp.from ?? ""} required className={input}>
              <option value="" disabled>
                Choose…
              </option>
              {places.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            To
            <select name="to" defaultValue={sp.to ?? ""} required className={input}>
              <option value="" disabled>
                Choose…
              </option>
              {places.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Date
            <input type="date" name="date" min={today} defaultValue={date} className={`${input} lg:w-40`} />
          </label>
          <label className={label}>
            Seats needed
            <input name="seats" inputMode="numeric" defaultValue={sp.seats ?? "10"} className={`${input} lg:w-24`} />
          </label>
          <button className={btn}>Find buses</button>
        </form>
      </Card>

      {result && (
        <div className="mt-5 grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-600">
              {result.options.length} buses on {formatDay(date, "long")}
            </p>
            <div className="flex gap-2 text-sm font-semibold">
              <Link
                className="text-brand-800 hover:underline"
                href={`/agent/bulk?${new URLSearchParams({ ...sp, date: addDays(date, -1) } as Record<string, string>)}`}
              >
                ← Earlier day
              </Link>
              <Link
                className="text-brand-800 hover:underline"
                href={`/agent/bulk?${new URLSearchParams({ ...sp, date: addDays(date, 1) } as Record<string, string>)}`}
              >
                Next day →
              </Link>
            </div>
          </div>
          {result.options.length === 0 && <Card>No buses on this day.</Card>}
          {result.options.map((o) => {
            const enough = !o.cancelled && o.seatsLeft >= need;
            const href = `/agent/bulk?${new URLSearchParams({
              scheduleId: o.scheduleId,
              date: o.serviceDate,
              from: o.board.slug,
              to: o.drop.slug,
              sfrom: sp.from ?? "",
              sto: sp.to ?? "",
            })}`;
            return (
              <div
                key={o.key}
                className={`flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 ${enough ? "" : "opacity-60"}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-extrabold tabular-nums text-brand-950">
                    {formatTime(o.board.at)} → {formatTime(o.drop.at)}
                    <span className="ml-2 text-xs font-semibold text-slate-500">
                      {formatDuration(o.durationMinutes)}
                    </span>
                  </p>
                  <p className="truncate text-sm text-slate-600">
                    {o.board.name} → {o.drop.name}
                    {o.operatorName ? ` · ${o.operatorName}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold tabular-nums">{o.farePaise ? formatPaise(o.farePaise) : "—"}</p>
                  <p className={`text-xs font-semibold ${enough ? "text-leaf-700" : "text-red-700"}`}>
                    {o.cancelled ? "Cancelled" : `${o.seatsLeft} seats free`}
                  </p>
                </div>
                {enough ? (
                  <Link href={href} className={btn}>
                    Select
                  </Link>
                ) : (
                  <span className="text-xs font-semibold text-slate-500">
                    {o.cancelled ? "" : `Not enough seats for ${need}`}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
