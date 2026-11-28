import type { Metadata } from "next";
import { Card, PageTitle, Stat, Table, btn, btnGhost, input, label, td } from "@/components/admin/ui";
import { MAX_REPORT_DAYS, bookingsReport, reportRange, salesByServiceDate } from "@/lib/admin-data";
import { formatPaise } from "@/lib/money";
import { addDays, formatDay, istDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { from, to } = reportRange(await searchParams);
  const [byTravel, bookings] = await Promise.all([salesByServiceDate(from, to), bookingsReport(from, to)]);

  const istDay = (d: Date) => istDateString(d);
  const days = new Map<string, { sold: number; seats: number; gross: number; refunds: number }>();
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { sold: 0, seats: 0, gross: 0, refunds: 0 });
  for (const b of bookings) {
    const made = days.get(istDay(b.createdAt));
    if (made) {
      made.sold++;
      made.seats += b.seats.length;
      made.gross += b.totalPaise;
    }
    const cancelled = b.cancelledAt && days.get(istDay(b.cancelledAt));
    if (cancelled) cancelled.refunds += b.refundPaise ?? 0;
  }
  const totals = [...days.values()].reduce(
    (a, d) => ({
      sold: a.sold + d.sold,
      seats: a.seats + d.seats,
      gross: a.gross + d.gross,
      refunds: a.refunds + d.refunds,
    }),
    { sold: 0, seats: 0, gross: 0, refunds: 0 },
  );
  const seatsTravelled = byTravel.reduce((n, d) => n + d.seatsSold, 0);
  const capacity = byTravel.reduce((n, d) => n + d.capacity, 0);
  const qs = `from=${from}&to=${to}`;

  return (
    <>
      <PageTitle title="Reports" sub={`${formatDay(from)} to ${formatDay(to)} (IST)`}>
        <form className="flex flex-wrap items-end gap-2">
          <label className={label}>
            From
            <input type="date" name="from" defaultValue={from} className={`${input} w-40`} />
          </label>
          <label className={label}>
            To
            <input type="date" name="to" defaultValue={to} className={`${input} w-40`} />
          </label>
          <button className={btnGhost}>Show</button>
        </form>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Sales"
          value={formatPaise(totals.gross)}
          hint={`${totals.sold} bookings · ${totals.seats} seats`}
        />
        <Stat label="Refunds" value={formatPaise(totals.refunds)} />
        <Stat label="Net" value={formatPaise(totals.gross - totals.refunds)} />
        <Stat
          label="Load factor"
          value={`${capacity ? Math.round((seatsTravelled / capacity) * 100) : 0}%`}
          hint={`${seatsTravelled} of ${capacity} seats on travel dates`}
        />
      </div>

      <Card title="By booking date" className="mt-5">
        <Table head={["Day", "Bookings", "Seats", "Sales", "Refunds", "Net"]}>
          {[...days.entries()].map(([d, v]) => (
            <tr key={d}>
              <td className={td}>{formatDay(d)}</td>
              <td className={`${td} tabular-nums`}>{v.sold}</td>
              <td className={`${td} tabular-nums`}>{v.seats}</td>
              <td className={`${td} tabular-nums`}>{formatPaise(v.gross)}</td>
              <td className={`${td} tabular-nums`}>{formatPaise(v.refunds)}</td>
              <td className={`${td} font-semibold tabular-nums`}>{formatPaise(v.gross - v.refunds)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="mt-5 flex flex-wrap gap-2">
        <a href={`/admin/reports/csv?${qs}&kind=bookings`} className={btn}>
          Download bookings CSV
        </a>
        <a href={`/admin/reports/csv?${qs}&kind=passengers`} className={btnGhost}>
          Download passenger CSV
        </a>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Opens in Excel or Google Sheets. Up to {MAX_REPORT_DAYS} days at a time.
      </p>
    </>
  );
}
