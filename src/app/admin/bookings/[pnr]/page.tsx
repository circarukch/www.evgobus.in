import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { resendTicketAction, staffCancelBookingAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, STATUS_TONE, btnDanger, btnGhost, input } from "@/components/admin/ui";
import { refundPolicy } from "@/lib/booking";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { boardingTime } from "@/lib/staff";
import { formatDay, formatTime } from "@/lib/time";

type Props = { params: Promise<{ pnr: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Booking ${(await params).pnr}` };
}

const when = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function StaffBookingPage({ params, searchParams }: Props) {
  const pnr = (await params).pnr.toUpperCase();
  const sp = await searchParams;
  const b = await db.booking.findUnique({
    where: { pnr },
    include: {
      seats: { orderBy: { seatCode: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
      rescheduledFrom: { select: { pnr: true } },
      rescheduledTo: { select: { pnr: true, status: true } },
      trip: {
        include: {
          bus: true,
          schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } },
        },
      },
    },
  });
  if (!b) notFound();
  const [notes, audits] = await Promise.all([
    db.notificationLog.findMany({ where: { bookingId: b.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.auditLog.findMany({
      where: { entity: "Booking", entityId: b.id },
      include: { user: { select: { phone: true, name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const stops = b.trip.schedule.route.stops;
  const board = stops.find((s) => s.sequence === b.fromSeq)!;
  const drop = stops.find((s) => s.sequence === b.toSeq)!;
  const boardAt = boardingTime(b.trip.serviceDate, b.trip.schedule.departMinutes, stops, b.fromSeq);
  const dropAt = boardingTime(b.trip.serviceDate, b.trip.schedule.departMinutes, stops, b.toSeq);
  const date = b.trip.serviceDate.toISOString().slice(0, 10);
  const policy = refundPolicy(boardAt);
  const fares = b.seats.reduce((n, s) => n + s.farePaise, 0);
  const canCancel = b.status === "CONFIRMED" || b.status === "PENDING_PAYMENT";

  return (
    <>
      <PageTitle title={`Booking ${b.pnr}`} sub={`Made ${when(b.createdAt)} · ${b.source}`}>
        <Pill tone={STATUS_TONE[b.status]}>{b.status.replace("_", " ").toLowerCase()}</Pill>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="grid gap-5 xl:col-span-2">
          <Card title="Journey">
            <p className="text-lg font-bold text-brand-950">
              {board.stop.name}, {board.stop.city} → {drop.stop.name}, {drop.stop.city}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {formatDay(date, "long")} · boards {formatTime(boardAt)} · arrives {formatTime(dropAt)} ·{" "}
              {b.trip.schedule.route.name} · bus {b.trip.bus?.regNo ?? "not assigned"}
              {b.trip.status === "CANCELLED" && <b className="text-red-700"> · trip cancelled</b>}
            </p>
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {b.seats.map((s) => (
                <li key={s.id} className="flex justify-between gap-2 py-2">
                  <span>
                    <b className="tabular-nums">{s.seatCode}</b> · {s.passengerName} ({s.passengerGender},{" "}
                    {s.passengerAge})
                  </span>
                  <span className="tabular-nums">{formatPaise(s.farePaise)}</span>
                </li>
              ))}
            </ul>
            {(b.rescheduledFrom || b.rescheduledTo) && (
              <p className="mt-2 text-sm text-slate-600">
                {b.rescheduledFrom && (
                  <>
                    Moved from{" "}
                    <Link
                      className="font-semibold text-brand-800 hover:underline"
                      href={`/admin/bookings/${b.rescheduledFrom.pnr}`}
                    >
                      {b.rescheduledFrom.pnr}
                    </Link>
                    .{" "}
                  </>
                )}
                {b.rescheduledTo && (
                  <>
                    Moved to{" "}
                    <Link
                      className="font-semibold text-brand-800 hover:underline"
                      href={`/admin/bookings/${b.rescheduledTo.pnr}`}
                    >
                      {b.rescheduledTo.pnr}
                    </Link>{" "}
                    ({b.rescheduledTo.status.toLowerCase()}).
                  </>
                )}
              </p>
            )}
          </Card>

          <Card title="Money">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
              <dt className="text-slate-500">Charged</dt>
              <dd className="font-semibold tabular-nums">{formatPaise(b.totalPaise)}</dd>
              <dt className="text-slate-500">Seat fares</dt>
              <dd className="tabular-nums">{formatPaise(fares)}</dd>
              <dt className="text-slate-500">Flexi</dt>
              <dd className="tabular-nums">{b.flexi ? formatPaise(b.flexiPaise) : "No"}</dd>
              <dt className="text-slate-500">Miles used / earned</dt>
              <dd className="tabular-nums">
                {b.milesUsed} / {b.milesEarned}
              </dd>
              <dt className="text-slate-500">Refunded</dt>
              <dd className="tabular-nums">{b.refundPaise != null ? formatPaise(b.refundPaise) : "—"}</dd>
            </dl>
            {b.payments.length > 0 && (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {b.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span className="font-mono text-xs">{p.providerPaymentId ?? p.providerOrderId}</span>
                    <span>
                      {formatPaise(p.amountPaise)} · {p.status.toLowerCase()}
                      {p.providerRefundId && <span className="text-slate-500"> · refund {p.providerRefundId}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Messages sent">
            {notes.length === 0 ? (
              <p className="text-sm text-slate-500">None yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {notes.map((n) => (
                  <li key={n.id} className="flex flex-wrap justify-between gap-2 py-2">
                    <span>
                      {n.channel} · {n.template.replace(/_/g, " ")} · {n.to}
                    </span>
                    <span className={n.status === "sent" || n.status === "logged" ? "text-slate-500" : "text-red-700"}>
                      {n.status}
                      {n.error ? `: ${n.error}` : ""} · {when(n.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="grid h-fit gap-5">
          <Card title="Contact">
            <p className="text-sm">
              <a href={`tel:+91${b.contactPhone}`} className="font-semibold text-brand-800 hover:underline">
                +91 {b.contactPhone}
              </a>
            </p>
            {b.contactEmail && <p className="mt-1 break-all text-sm">{b.contactEmail}</p>}
            <p className="mt-3">
              <Link
                href={`/admin/bookings?q=${b.contactPhone}`}
                className="text-sm font-semibold text-brand-800 hover:underline"
              >
                Other bookings from this number →
              </Link>
            </p>
          </Card>

          <Card title="Actions">
            <div className="grid gap-3">
              {b.status === "CONFIRMED" && (
                <form action={resendTicketAction}>
                  <input type="hidden" name="pnr" value={b.pnr} />
                  <button className={`${btnGhost} w-full`}>Resend ticket</button>
                </form>
              )}
              {canCancel ? (
                <>
                  <form action={staffCancelBookingAction} className="grid gap-2">
                    <input type="hidden" name="pnr" value={b.pnr} />
                    <input type="hidden" name="mode" value="policy" />
                    <button className={`${btnGhost} w-full`}>
                      Cancel by policy ({policy.percent}%: {formatPaise(Math.floor((fares * policy.percent) / 100))})
                    </button>
                  </form>
                  <form action={staffCancelBookingAction} className="grid gap-2 rounded-xl bg-red-50 p-3">
                    <input type="hidden" name="pnr" value={b.pnr} />
                    <input type="hidden" name="mode" value="full" />
                    <input name="reason" required placeholder="Reason for full refund" className={input} />
                    <button className={btnDanger}>Cancel with full refund ({formatPaise(fares + b.flexiPaise)})</button>
                  </form>
                </>
              ) : (
                <p className="text-sm text-slate-500">No actions for a {b.status.toLowerCase()} booking.</p>
              )}
            </div>
          </Card>

          {audits.length > 0 && (
            <Card title="Staff history">
              <ul className="grid gap-2 text-sm">
                {audits.map((a) => (
                  <li key={a.id}>
                    <b>{a.action}</b> by {a.user.name ?? a.user.phone}
                    <p className="text-xs text-slate-500">{when(a.createdAt)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
