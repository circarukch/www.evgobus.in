import { siteUrl } from "@/lib/site";
import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { CancelPanel } from "@/components/CancelPanel";
import { PayPanel } from "@/components/PayPanel";
import { applyMilesAction, applyPassAction, payFromWalletAction } from "@/app/booking/actions";
import { usablePasses } from "@/lib/passes";
import { redeemLimit } from "@/lib/miles";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmt, getDict } from "@/i18n";
import { co2SavedKg, getBookingForCustomer, refundPolicy } from "@/lib/booking";
import { formatPaise } from "@/lib/money";
import { paymentsTestMode } from "@/lib/razorpay";
import { CHANGE_CUTOFF_HOURS, canChangeDate } from "@/lib/reschedule";
import { ticketStops } from "@/lib/ticket";
import { formatDay, formatDuration, formatTime, istDateString, isValidDateString } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

type Props = {
  params: Promise<{ pnr: string }>;
  searchParams: Promise<{ t?: string; walletError?: string; passError?: string; ret?: string }>;
};

export default async function BookingPage({ params, searchParams }: Props) {
  const { pnr } = await params;
  const { t, walletError, passError, ret: retParam } = await searchParams;
  const [booking, { t: tr, locale }] = await Promise.all([getBookingForCustomer(pnr, t), getDict()]);
  const L = tr.booking;
  const GENDER: Record<string, string> = { F: L.genderF, M: L.genderM, X: L.genderX };

  if (!booking || !t) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-10 text-center sm:px-6">
        <h1 className="text-xl font-bold text-brand-900">{L.notFoundTitle}</h1>
        <p className="mt-2 text-slate-600">{L.notFoundBody}</p>
        <Link href="/manage" className="mt-5 inline-block rounded-xl bg-brand-800 px-5 py-3 font-bold text-white">
          {L.findMine}
        </Link>
      </div>
    );
  }

  const { board, drop, distanceKm } = ticketStops(booking);
  const status = booking.status;
  const isPending = status === "PENDING_PAYMENT" && booking.holdExpiresAt && booking.holdExpiresAt > new Date();
  const isConfirmed = status === "CONFIRMED";
  // Round trip: this was the onward leg, and the customer still has the return to book.
  const ret = isValidDateString(retParam) && retParam >= istDateString(board.at) ? retParam : null;
  const returnHref = ret
    ? `/search?${new URLSearchParams({
        from: `city:${drop.stop.city}`,
        to: `city:${board.stop.city}`,
        date: ret,
        trip: "round",
        leg: "return",
        onward: booking.pnr,
      })}`
    : null;
  const viewer = isPending ? await currentUser() : null;
  const fares = booking.seats.reduce((n, s) => n + s.farePaise, 0);
  const milesOwner = viewer && !booking.agentId && viewer.id === booking.userId ? viewer : null;
  const passes = milesOwner ? await usablePasses(milesOwner.id, booking) : [];
  const appliedPass = booking.userPassId
    ? await db.userPass.findUnique({ where: { id: booking.userPassId }, include: { product: true } })
    : null;
  const milesCap = milesOwner ? redeemLimit(fares, milesOwner.milesBalance + booking.milesUsed) : 0;
  const agent =
    viewer?.role === "AGENT" && viewer.agentId === booking.agentId
      ? await db.agent.findUnique({ where: { id: booking.agentId! } })
      : null;
  const departed = board.at <= new Date();
  const site = siteUrl();
  const ticketUrl = `${site}/booking/${booking.pnr}?t=${t}`;
  const qrSvg = isConfirmed
    ? await QRCode.toString(ticketUrl, {
        type: "svg",
        margin: 0,
        errorCorrectionLevel: "M",
        color: { dark: "#04304f", light: "#ffffff" },
      })
    : null;
  const co2 = co2SavedKg(distanceKm, booking.seats.length);
  const policy = refundPolicy(board.at);
  const minutes = Math.round((drop.at.getTime() - board.at.getTime()) / 60_000);

  const banner = isConfirmed
    ? { cls: "bg-leaf-50 text-leaf-700 ring-leaf-500/30", text: L.confirmed }
    : isPending
      ? { cls: "bg-brand-50 text-brand-900 ring-brand-800/20", text: L.pending }
      : status === "RESCHEDULED"
        ? {
            cls: "bg-slate-100 text-slate-700 ring-slate-300",
            text: L.moved,
          }
        : status === "CANCELLED"
          ? {
              cls: "bg-slate-100 text-slate-700 ring-slate-300",
              text: booking.refundPaise
                ? fmt(L.cancelledRefund, { amount: formatPaise(booking.refundPaise) })
                : L.cancelled,
            }
          : {
              cls: "bg-red-50 text-red-700 ring-red-200",
              text: L.expired,
            };

  return (
    <div className="mx-auto grid max-w-5xl gap-5 px-4 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="grid gap-5">
        <p className={`rounded-xl px-4 py-3 text-sm font-semibold ring-1 ${banner.cls}`} role="status">
          {banner.text}
        </p>

        <article className="overflow-hidden rounded-3xl bg-white shadow-lg shadow-brand-900/10 ring-1 ring-slate-900/5">
          <header className="flex items-start justify-between gap-3 bg-gradient-to-br from-brand-900 via-brand-800 to-teal-brand px-5 py-4 text-white">
            <div>
              <p className="text-xs uppercase tracking-wide text-white/70">{L.pnr}</p>
              <p className="font-mono text-2xl font-extrabold tracking-wider">{booking.pnr}</p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-white/70">{L.travelDate}</p>
              <p className="font-bold">{formatDay(istDateString(board.at), "long", locale)}</p>
            </div>
          </header>

          <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
                <div className="min-w-0">
                  <p className="whitespace-nowrap text-2xl font-extrabold text-brand-900">
                    {formatTime(board.at, locale)}
                  </p>
                  <p className="text-sm font-semibold">{board.stop.name}</p>
                  <p className="text-xs text-slate-500">{board.stop.landmark ?? board.stop.city}</p>
                </div>
                <p className="pt-2 text-xs text-slate-500">{formatDuration(minutes)}</p>
                <div className="min-w-0 text-right">
                  <p className="whitespace-nowrap text-2xl font-extrabold text-brand-900">
                    {formatTime(drop.at, locale)}
                  </p>
                  <p className="text-sm font-semibold">{drop.stop.name}</p>
                  <p className="text-xs text-slate-500">{drop.stop.landmark ?? drop.stop.city}</p>
                </div>
              </div>

              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 font-semibold">{L.seat}</th>
                    <th className="py-1 font-semibold">{L.passenger}</th>
                    <th className="py-1 text-right font-semibold">{L.fare}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {booking.seats.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 font-bold text-brand-900">{s.seatCode}</td>
                      <td className="py-2">
                        {s.passengerName}
                        <span className="text-slate-500">
                          {" "}
                          · {s.passengerAge}, {GENDER[s.passengerGender] ?? s.passengerGender}
                        </span>
                      </td>
                      <td className="py-2 text-right">{formatPaise(s.farePaise)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  {booking.flexi && (
                    <tr>
                      <td colSpan={2} className="pt-2 text-slate-600">
                        {L.flexiLine}
                      </td>
                      <td className="pt-2 text-right">{formatPaise(booking.flexiPaise)}</td>
                    </tr>
                  )}
                  {booking.passDiscountPaise > 0 && (
                    <tr>
                      <td colSpan={2} className="pt-2 text-brand-800">
                        Pass
                      </td>
                      <td className="pt-2 text-right text-brand-800">−{formatPaise(booking.passDiscountPaise)}</td>
                    </tr>
                  )}
                  {booking.milesUsed > 0 && (
                    <tr>
                      <td colSpan={2} className="pt-2 text-leaf-700">
                        EVGO Miles ({booking.milesUsed})
                      </td>
                      <td className="pt-2 text-right text-leaf-700">−{formatPaise(booking.milesUsed * 100)}</td>
                    </tr>
                  )}
                  {booking.rescheduledFromId && (
                    <tr>
                      <td colSpan={3} className="pt-2 text-xs text-slate-500">
                        {L.movedNote}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={2} className="pt-2 font-bold">
                      {booking.rescheduledFromId ? L.paidForChange : L.total}
                    </td>
                    <td className="pt-2 text-right font-extrabold text-brand-900">{formatPaise(booking.totalPaise)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {qrSvg && (
              <div className="mx-auto w-44 text-center sm:w-40">
                <div
                  className="rounded-2xl bg-white p-2 ring-1 ring-slate-200"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
                <p className="mt-2 text-xs text-slate-500">{L.scan}</p>
              </div>
            )}
          </div>

          {isConfirmed && (
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 bg-leaf-50 px-5 py-3 text-sm">
              <p className="font-semibold text-leaf-700">{fmt(L.co2, { kg: co2 })}</p>
              <p className="text-xs text-slate-500">{fmt(L.contact, { phone: booking.contactPhone })}</p>
            </footer>
          )}
        </article>
      </div>

      <aside className="grid gap-4">
        {isConfirmed && ret && returnHref && (
          <div className="rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-teal-brand p-4 text-white shadow-lg shadow-brand-900/20 sm:p-5 print:hidden">
            <h2 className="font-bold">{L.returnTitle}</h2>
            <p className="mt-1 text-sm text-white/85">
              {fmt(L.returnBody, { from: drop.stop.city, to: board.stop.city, date: formatDay(ret, "long", locale) })}
            </p>
            <Link
              href={returnHref}
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-leaf-500 px-5 text-sm font-bold text-brand-950 transition hover:bg-leaf-400"
            >
              {L.returnCta} →
            </Link>
          </div>
        )}
        {isPending && ret && (
          <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800 ring-1 ring-brand-800/10 print:hidden">
            {fmt(L.returnAfterPay, { date: formatDay(ret, "long", locale) })}
          </p>
        )}
        {isPending && agent && (
          <form
            action={payFromWalletAction}
            className="grid gap-2 rounded-2xl bg-white p-4 text-sm shadow-sm ring-2 ring-leaf-400 sm:p-5 print:hidden"
          >
            <input type="hidden" name="pnr" value={booking.pnr} />
            <input type="hidden" name="t" value={t} />
            {ret && <input type="hidden" name="ret" value={ret} />}
            <h2 className="font-bold text-brand-900">Agent wallet · {agent.name}</h2>
            <p className="text-slate-600">
              Balance {formatPaise(agent.balancePaise)}
              {agent.creditLimitPaise > 0 && ` (credit limit ${formatPaise(agent.creditLimitPaise)})`}. Your commission
              is credited when the ticket is issued.
            </p>
            {walletError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-800">
                {walletError}
              </p>
            )}
            <button className="min-h-12 rounded-xl bg-leaf-700 px-4 font-bold text-white hover:bg-leaf-700/90">
              Pay {formatPaise(booking.totalPaise)} from wallet
            </button>
          </form>
        )}
        {isPending && milesOwner && (passes.length > 0 || appliedPass) && (
          <form
            action={applyPassAction}
            className="grid gap-2 rounded-2xl bg-brand-50 p-4 text-sm ring-1 ring-brand-800/20 sm:p-5 print:hidden"
          >
            <input type="hidden" name="pnr" value={booking.pnr} />
            <input type="hidden" name="t" value={t} />
            {ret && <input type="hidden" name="ret" value={ret} />}
            <h2 className="font-bold text-brand-900">Your pass</h2>
            {passError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-800">
                {passError}
              </p>
            )}
            {appliedPass ? (
              <>
                <p className="text-slate-700">
                  {appliedPass.product.name} applied: {formatPaise(booking.passDiscountPaise)} off one seat.
                  {appliedPass.product.kind !== "COMMUTER" && ` Carry ID for ${appliedPass.holderName}.`}
                </p>
                <button name="remove" className="justify-self-start font-semibold text-brand-800 hover:underline">
                  Don&apos;t use the pass
                </button>
              </>
            ) : (
              <>
                {passes.map((p) => (
                  <label key={p.id} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="passId"
                      value={p.id}
                      defaultChecked={p.id === passes[0].id}
                      className="size-4"
                    />
                    <span>
                      <b>{p.product.name}</b>
                      <span className="text-slate-600">
                        {p.product.kind === "COMMUTER"
                          ? ` · ${p.ridesLeft} rides left, covers one seat`
                          : ` · ${(p.product.discountBps ?? 0) / 100}% off one seat`}
                      </span>
                    </span>
                  </label>
                ))}
                <button className="min-h-11 justify-self-start rounded-xl bg-brand-900 px-4 font-bold text-white">
                  Use pass
                </button>
              </>
            )}
          </form>
        )}
        {isPending && milesOwner && (milesCap > 0 || booking.milesUsed > 0) && (
          <form
            action={applyMilesAction}
            className="grid gap-2 rounded-2xl bg-leaf-50 p-4 text-sm ring-1 ring-leaf-400/50 sm:p-5 print:hidden"
          >
            <input type="hidden" name="pnr" value={booking.pnr} />
            <input type="hidden" name="t" value={t} />
            {ret && <input type="hidden" name="ret" value={ret} />}
            <h2 className="font-bold text-leaf-700">EVGO Miles</h2>
            {booking.milesUsed > 0 ? (
              <>
                <p className="text-slate-700">
                  {booking.milesUsed} miles applied: {formatPaise(booking.milesUsed * 100)} off.
                </p>
                <button name="remove" className="justify-self-start font-semibold text-brand-800 hover:underline">
                  Remove miles
                </button>
              </>
            ) : (
              <>
                <p className="text-slate-700">
                  You have {milesOwner.milesBalance} miles. Use up to {milesCap} on this trip (
                  {formatPaise(milesCap * 100)} off).
                </p>
                <div className="flex gap-2">
                  <input
                    name="miles"
                    type="number"
                    min={1}
                    max={milesCap}
                    defaultValue={milesCap}
                    aria-label="Miles to use"
                    className="min-h-11 w-28 rounded-xl border-0 bg-white px-3 ring-1 ring-slate-300"
                  />
                  <button className="min-h-11 rounded-xl bg-leaf-700 px-4 font-bold text-white">Use miles</button>
                </div>
              </>
            )}
          </form>
        )}
        {isPending && booking.holdExpiresAt && (
          <PayPanel
            pnr={booking.pnr}
            token={t}
            amountLabel={formatPaise(booking.totalPaise)}
            holdExpiresAt={booking.holdExpiresAt.toISOString()}
            testMode={paymentsTestMode()}
          />
        )}
        {isConfirmed && booking.milesEarned > 0 && (
          <Link
            href="/rewards"
            className="block rounded-2xl bg-leaf-50 p-4 text-sm font-semibold text-leaf-700 ring-1 ring-leaf-400/50 sm:p-5 print:hidden"
          >
            You earned {booking.milesEarned} EVGO Miles on this trip →
          </Link>
        )}
        {isConfirmed && (
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-900/5 sm:p-5 print:hidden">
            <h2 className="font-bold text-brand-900">{L.keepTitle}</h2>
            <p className="mt-1 text-slate-600">{L.keepBody}</p>
          </div>
        )}
        {isConfirmed && canChangeDate(booking) && (
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-900/5 sm:p-5 print:hidden">
            <h2 className="font-bold text-brand-900">{L.changeTitle}</h2>
            <p className="mt-1 text-slate-600">
              {booking.flexi ? L.changeFree : L.changeFee} {fmt(L.changeUntil, { h: CHANGE_CUTOFF_HOURS })}
            </p>
            <Link
              href={`/booking/${booking.pnr}/change?t=${t}`}
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-4 font-bold text-white hover:bg-brand-900"
            >
              {L.pickDate}
            </Link>
          </div>
        )}
        {isConfirmed && !departed && (
          <CancelPanel
            pnr={booking.pnr}
            token={t}
            policy={
              policy.percent === 90
                ? tr.cancel.policy90
                : policy.percent === 50
                  ? tr.cancel.policy50
                  : tr.cancel.policy0
            }
            refundLabel={formatPaise(
              Math.floor((booking.seats.reduce((sum, s) => sum + s.farePaise, 0) * policy.percent) / 100),
            )}
          />
        )}
        {!isConfirmed && !isPending && (
          <Link href="/" className="rounded-xl bg-brand-800 px-5 py-3 text-center font-bold text-white">
            {L.searchAgain}
          </Link>
        )}
      </aside>
    </div>
  );
}
