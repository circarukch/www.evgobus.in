import type { Metadata } from "next";
import Link from "next/link";
import QRCode from "qrcode";
import { CancelPanel } from "@/components/CancelPanel";
import { PayPanel } from "@/components/PayPanel";
import { co2SavedKg, getBookingForCustomer, refundPolicy } from "@/lib/booking";
import { formatPaise } from "@/lib/money";
import { paymentsTestMode } from "@/lib/razorpay";
import { CHANGE_CUTOFF_HOURS, canChangeDate } from "@/lib/reschedule";
import { ticketStops } from "@/lib/ticket";
import { formatDay, formatDuration, formatTime, istDateString } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking", robots: { index: false } };

type Props = { params: Promise<{ pnr: string }>; searchParams: Promise<{ t?: string }> };

const GENDER: Record<string, string> = { F: "Female", M: "Male", X: "Other" };

export default async function BookingPage({ params, searchParams }: Props) {
  const { pnr } = await params;
  const { t } = await searchParams;
  const booking = await getBookingForCustomer(pnr, t);

  if (!booking || !t) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-10 text-center sm:px-6">
        <h1 className="text-xl font-bold text-brand-900">We couldn&rsquo;t open that booking</h1>
        <p className="mt-2 text-slate-600">
          The link may be incomplete. Find it with your PNR and mobile number instead.
        </p>
        <Link href="/manage" className="mt-5 inline-block rounded-xl bg-brand-800 px-5 py-3 font-bold text-white">
          Find my booking
        </Link>
      </div>
    );
  }

  const { board, drop, distanceKm } = ticketStops(booking);
  const status = booking.status;
  const isPending = status === "PENDING_PAYMENT" && booking.holdExpiresAt && booking.holdExpiresAt > new Date();
  const isConfirmed = status === "CONFIRMED";
  const departed = board.at <= new Date();
  const siteUrl = process.env.SITE_URL ?? "https://www.evgobus.in";
  const ticketUrl = `${siteUrl}/booking/${booking.pnr}?t=${t}`;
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
    ? { cls: "bg-leaf-50 text-leaf-700 ring-leaf-500/30", text: "Booking confirmed. Show the QR code when you board." }
    : isPending
      ? { cls: "bg-brand-50 text-brand-900 ring-brand-800/20", text: "Almost done. Pay to confirm your seats." }
      : status === "RESCHEDULED"
        ? {
            cls: "bg-slate-100 text-slate-700 ring-slate-300",
            text: "This booking was moved to another date. Use your new ticket.",
          }
        : status === "CANCELLED"
          ? {
              cls: "bg-slate-100 text-slate-700 ring-slate-300",
              text: `This booking was cancelled${booking.refundPaise ? `. Refund: ${formatPaise(booking.refundPaise)}` : ""}.`,
            }
          : {
              cls: "bg-red-50 text-red-700 ring-red-200",
              text: "This seat hold expired before payment. Please book again.",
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
              <p className="text-xs uppercase tracking-wide text-white/70">PNR</p>
              <p className="font-mono text-2xl font-extrabold tracking-wider">{booking.pnr}</p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-white/70">Travel date</p>
              <p className="font-bold">{formatDay(istDateString(board.at), "long")}</p>
            </div>
          </header>

          <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
                <div className="min-w-0">
                  <p className="whitespace-nowrap text-2xl font-extrabold text-brand-900">{formatTime(board.at)}</p>
                  <p className="text-sm font-semibold">{board.stop.name}</p>
                  <p className="text-xs text-slate-500">{board.stop.landmark ?? board.stop.city}</p>
                </div>
                <p className="pt-2 text-xs text-slate-500">{formatDuration(minutes)}</p>
                <div className="min-w-0 text-right">
                  <p className="whitespace-nowrap text-2xl font-extrabold text-brand-900">{formatTime(drop.at)}</p>
                  <p className="text-sm font-semibold">{drop.stop.name}</p>
                  <p className="text-xs text-slate-500">{drop.stop.landmark ?? drop.stop.city}</p>
                </div>
              </div>

              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 font-semibold">Seat</th>
                    <th className="py-1 font-semibold">Passenger</th>
                    <th className="py-1 text-right font-semibold">Fare</th>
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
                        Flexi (one free date change)
                      </td>
                      <td className="pt-2 text-right">{formatPaise(booking.flexiPaise)}</td>
                    </tr>
                  )}
                  {booking.rescheduledFromId && (
                    <tr>
                      <td colSpan={3} className="pt-2 text-xs text-slate-500">
                        Moved from an earlier booking; fares were paid there.
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td colSpan={2} className="pt-2 font-bold">
                      {booking.rescheduledFromId ? "Paid for this change" : "Total"}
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
                <p className="mt-2 text-xs text-slate-500">Scan at boarding</p>
              </div>
            )}
          </div>

          {isConfirmed && (
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 bg-leaf-50 px-5 py-3 text-sm">
              <p className="font-semibold text-leaf-700">
                🌱 About {co2} kg of tailpipe CO₂ avoided compared with a diesel coach
              </p>
              <p className="text-xs text-slate-500">Contact: +91 {booking.contactPhone}</p>
            </footer>
          )}
        </article>
      </div>

      <aside className="grid gap-4">
        {isPending && booking.holdExpiresAt && (
          <PayPanel
            pnr={booking.pnr}
            token={t}
            amountLabel={formatPaise(booking.totalPaise)}
            holdExpiresAt={booking.holdExpiresAt.toISOString()}
            testMode={paymentsTestMode()}
          />
        )}
        {isConfirmed && (
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-900/5 sm:p-5 print:hidden">
            <h2 className="font-bold text-brand-900">Keep your ticket handy</h2>
            <p className="mt-1 text-slate-600">
              Bookmark this page or add it to your home screen. It is your ticket, so share the link only with people
              travelling with you.
            </p>
          </div>
        )}
        {isConfirmed && canChangeDate(booking) && (
          <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-900/5 sm:p-5 print:hidden">
            <h2 className="font-bold text-brand-900">Change travel date</h2>
            <p className="mt-1 text-slate-600">
              {booking.flexi ? "Free with your Flexi add-on." : "A small fee applies."} Possible up to{" "}
              {CHANGE_CUTOFF_HOURS} hours before departure.
            </p>
            <Link
              href={`/booking/${booking.pnr}/change?t=${t}`}
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-4 font-bold text-white hover:bg-brand-900"
            >
              Pick a new date
            </Link>
          </div>
        )}
        {isConfirmed && !departed && (
          <CancelPanel
            pnr={booking.pnr}
            token={t}
            policy={policy.label}
            refundLabel={formatPaise(Math.floor((booking.totalPaise * policy.percent) / 100))}
          />
        )}
        {!isConfirmed && !isPending && (
          <Link href="/" className="rounded-xl bg-brand-800 px-5 py-3 text-center font-bold text-white">
            Search buses again
          </Link>
        )}
      </aside>
    </div>
  );
}
