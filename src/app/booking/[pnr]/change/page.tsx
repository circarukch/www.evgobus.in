import type { Metadata } from "next";
import Link from "next/link";
import { changeDateAction } from "@/app/booking/actions";
import { fmt, getDict } from "@/i18n";
import { getBookingForCustomer } from "@/lib/booking";
import { formatPaise } from "@/lib/money";
import { CHANGE_CUTOFF_HOURS, CHANGE_FEE_PAISE_PER_SEAT, canChangeDate, changeOptions } from "@/lib/reschedule";
import { ticketStops } from "@/lib/ticket";
import { addDays, formatDay, formatDuration, formatTime, istDateString, isValidDateString } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Change travel date", robots: { index: false } };

type Props = {
  params: Promise<{ pnr: string }>;
  searchParams: Promise<{ t?: string; date?: string; error?: string }>;
};

export default async function ChangePage({ params, searchParams }: Props) {
  const { pnr } = await params;
  const { t, date: dateParam, error } = await searchParams;
  const [booking, { t: tr, locale }] = await Promise.all([getBookingForCustomer(pnr, t), getDict()]);
  const C = tr.change;
  if (!booking || !t) {
    return <p className="mx-auto max-w-lg px-4 pt-10 text-center text-slate-600">{tr.booking.notFoundTitle}</p>;
  }

  const { board, drop } = ticketStops(booking);
  const back = `/booking/${booking.pnr}?t=${t}`;
  if (!canChangeDate(booking)) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-10 text-center sm:px-6">
        <p className="text-slate-700">{fmt(C.cannot, { h: CHANGE_CUTOFF_HOURS })}</p>
        <Link href={back} className="mt-4 inline-block font-semibold text-brand-800 hover:underline">
          {C.back}
        </Link>
      </div>
    );
  }

  const today = istDateString();
  const current = istDateString(board.at);
  const date = isValidDateString(dateParam) && dateParam >= today ? dateParam : addDays(current, 1);
  const options = await changeOptions(booking, date);

  return (
    <div className="mx-auto max-w-2xl px-4 pt-6 sm:px-6">
      <Link href={back} className="text-sm font-semibold text-brand-800 hover:underline">
        {C.back}
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold text-brand-900">{C.title}</h1>
      <p className="mt-1 text-sm text-slate-600">
        {booking.pnr} · {board.stop.name} → {drop.stop.name} ·{" "}
        {fmt(C.now, { date: formatDay(current, "long", locale), time: formatTime(board.at, locale) })}
      </p>
      <p
        className={`mt-3 rounded-xl px-4 py-3 text-sm ring-1 ${booking.flexi ? "bg-leaf-50 text-leaf-700 ring-leaf-500/30" : "bg-brand-50 text-brand-900 ring-brand-800/20"}`}
      >
        {booking.flexi ? C.flexiFree : fmt(C.feeNote, { fee: formatPaise(CHANGE_FEE_PAISE_PER_SEAT) })}
      </p>

      <form method="get" className="mt-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="t" value={t} />
        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{C.newDate}</span>
          <input
            type="date"
            name="date"
            min={today}
            defaultValue={date}
            className="mt-1 block rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base shadow-sm"
          />
        </label>
        <button className="min-h-12 rounded-xl bg-brand-800 px-5 font-bold text-white">{C.show}</button>
      </form>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <h2 className="mt-6 text-sm font-bold uppercase tracking-wide text-slate-500">
        {formatDay(date, "long", locale)}
      </h2>
      {options.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-slate-600 ring-1 ring-slate-900/5">
          {booking.seats.length === 1 ? C.noneOne : fmt(C.none, { n: booking.seats.length })}
        </p>
      ) : (
        <ul className="mt-2 grid gap-3">
          {options.map(({ ctx, free, sameSeats, charge }) => (
            <li
              key={ctx.schedule.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5"
            >
              <div>
                <p className="text-lg font-extrabold text-brand-900">
                  {formatTime(ctx.board.at, locale)} → {formatTime(ctx.drop.at, locale)}
                  <span className="ml-2 text-xs font-semibold text-slate-500">
                    {formatDuration(Math.round((+ctx.drop.at - +ctx.board.at) / 60000))}
                  </span>
                </p>
                <p className="text-xs text-slate-500">
                  {fmt(C.free, { n: free })} · {sameSeats ? C.same : C.newSeats}
                </p>
              </div>
              <form action={changeDateAction}>
                <input type="hidden" name="pnr" value={booking.pnr} />
                <input type="hidden" name="t" value={t} />
                <input type="hidden" name="scheduleId" value={ctx.schedule.id} />
                <input type="hidden" name="date" value={date} />
                <button className="min-h-11 rounded-xl bg-leaf-500 px-4 text-sm font-bold text-brand-950 hover:bg-leaf-400">
                  {charge.total === 0 ? C.moveFree : fmt(C.moveFee, { amount: formatPaise(charge.total) })}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
