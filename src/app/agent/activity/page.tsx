import type { Metadata } from "next";
import Link from "next/link";
import { LedgerTable } from "@/components/LedgerTable";
import {
  Card,
  PageTitle,
  Pill,
  STATUS_TONE,
  Stat,
  TabLink,
  Table,
  btn,
  btnGhost,
  input,
  label,
  td,
} from "@/components/admin/ui";
import {
  activityQuery,
  agentBookings,
  agentLedger,
  agentTotals,
  parseActivityFilter,
  requireAgentPage,
  type ActivityView,
} from "@/lib/agent";
import { formatPaise } from "@/lib/money";
import { formatDay, formatTime, istInstant } from "@/lib/time";

export const metadata: Metadata = { title: "Activity" };

const VIEWS: { v: ActivityView; text: string }[] = [
  { v: "bookings", text: "Bookings" },
  { v: "cancellations", text: "Cancellations" },
  { v: "wallet", text: "Wallet statement" },
];

const KINDS = [
  ["", "All movements"],
  ["TOPUP", "Top-ups"],
  ["BOOKING", "Tickets sold"],
  ["COMMISSION", "Commission"],
  ["REFUND", "Refunds"],
  ["COMMISSION_REVERSAL", "Commission reversed"],
  ["ADJUSTMENT", "Adjustments"],
];

const when = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function AgentActivity({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { agentId } = await requireAgentPage("/agent/activity");
  const f = parseActivityFilter(await searchParams);
  const [totals, bookings, ledger] = await Promise.all([
    agentTotals(agentId, f),
    f.view === "wallet" ? null : agentBookings(agentId, f, 200),
    f.view === "wallet" ? agentLedger(agentId, f, 300) : null,
  ]);
  const tab = (v: ActivityView) => `/agent/activity?${activityQuery({ ...f, view: v, kind: "" })}`;

  return (
    <>
      <PageTitle title="Activity" sub={`${formatDay(f.from)} to ${formatDay(f.to)}`} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Sold"
          value={formatPaise(totals.salesPaise)}
          hint={`${totals.bookings} bookings · ${totals.seats} seats`}
        />
        <Stat label="Commission earned" value={formatPaise(totals.commissionPaise)} hint="after reversals" />
        <Stat
          label="Refunds to wallet"
          value={formatPaise(totals.refundsPaise)}
          hint={`${totals.cancelled} cancellations`}
        />
        <Stat label="Top-ups" value={formatPaise(totals.topupsPaise)} />
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="tablist">
        {VIEWS.map((x) => (
          <TabLink key={x.v} href={tab(x.v)} active={f.view === x.v}>
            {x.text}
          </TabLink>
        ))}
      </div>

      <Card className="mt-3">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[auto_auto_auto_1fr_auto] lg:items-end">
          <input type="hidden" name="view" value={f.view} />
          <label className={label}>
            From
            <input type="date" name="from" defaultValue={f.from} className={`${input} lg:w-40`} />
          </label>
          <label className={label}>
            To
            <input type="date" name="to" defaultValue={f.to} className={`${input} lg:w-40`} />
          </label>
          {f.view === "bookings" && (
            <label className={label}>
              Dates are
              <select name="by" defaultValue={f.by} className={input}>
                <option value="booked">Booking date</option>
                <option value="travel">Travel date</option>
              </select>
            </label>
          )}
          {f.view === "wallet" ? (
            <label className={label}>
              Type
              <select name="kind" defaultValue={f.kind} className={input}>
                {KINDS.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className={`${label} ${f.view === "cancellations" ? "lg:col-span-2" : ""}`}>
              Search
              <input
                name="q"
                defaultValue={f.q}
                placeholder="PNR, passenger, phone, group or your reference"
                className={input}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button className={btn}>Show</button>
            <a href={`/agent/activity/csv?${activityQuery(f)}`} className={btnGhost}>
              Download CSV
            </a>
          </div>
        </form>
      </Card>

      {ledger && (
        <Card title={`${ledger.rows.length} movements`} className="mt-5">
          <LedgerTable rows={ledger.rows} pnrs={ledger.pnrs} />
        </Card>
      )}

      {bookings && (
        <Card
          title={`${bookings.length}${bookings.length === 200 ? "+" : ""} ${f.view === "cancellations" ? "cancellations" : "bookings"}`}
          className="mt-5"
        >
          {bookings.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing in this period.</p>
          ) : (
            <Table
              head={
                f.view === "cancellations"
                  ? ["PNR", "Cancelled", "Travel", "Passengers", "Paid", "Refund"]
                  : ["PNR", "Booked", "Travel", "Passengers", "Price", "Commission", "Status"]
              }
            >
              {bookings.map((b) => {
                const date = b.trip.serviceDate.toISOString().slice(0, 10);
                const stop = (seq: number) => b.trip.schedule.route.stops.find((s) => s.sequence === seq)?.stop.name;
                return (
                  <tr key={b.id}>
                    <td className={td}>
                      <Link
                        href={`/booking/${b.pnr}?t=${b.accessToken}`}
                        className="font-mono font-bold text-brand-900 hover:underline"
                      >
                        {b.pnr}
                      </Link>
                      <p className="text-xs text-slate-500">{b.contactPhone}</p>
                      {b.partnerRef && <p className="text-xs text-slate-500">Ref {b.partnerRef}</p>}
                    </td>
                    <td className={`${td} whitespace-nowrap text-xs`}>
                      {when(f.view === "cancellations" ? b.cancelledAt! : b.createdAt)}
                    </td>
                    <td className={td}>
                      {formatDay(date)} {formatTime(istInstant(date, b.trip.schedule.departMinutes))}
                      <p className="text-xs text-slate-500">
                        {stop(b.fromSeq)} → {stop(b.toSeq)}
                      </p>
                    </td>
                    <td className={td}>
                      {b.groupName && <p className="text-xs font-semibold text-brand-800">{b.groupName}</p>}
                      {b.seats.length > 3
                        ? `${b.seats.length} seats · ${b.seats[0].passengerName} +${b.seats.length - 1}`
                        : b.seats.map((s) => `${s.seatCode} ${s.passengerName}`).join(", ")}
                    </td>
                    <td className={`${td} tabular-nums`}>{formatPaise(b.totalPaise)}</td>
                    {f.view === "cancellations" ? (
                      <td className={`${td} tabular-nums font-semibold text-leaf-700`}>
                        {formatPaise(b.refundPaise ?? 0)}
                      </td>
                    ) : (
                      <>
                        <td className={`${td} tabular-nums`}>
                          {b.walletPaid ? formatPaise(b.agentCommissionPaise) : "—"}
                        </td>
                        <td className={td}>
                          <Pill tone={STATUS_TONE[b.status]}>{b.status.replace("_", " ").toLowerCase()}</Pill>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </Table>
          )}
        </Card>
      )}
    </>
  );
}
