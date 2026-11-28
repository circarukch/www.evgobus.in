import Link from "next/link";
import { Table, td } from "@/components/admin/ui";
import { formatPaise } from "@/lib/money";

const KIND: Record<string, string> = {
  TOPUP: "Top-up",
  BOOKING: "Ticket sold",
  COMMISSION: "Commission",
  REFUND: "Refund",
  COMMISSION_REVERSAL: "Commission reversed",
  ADJUSTMENT: "Adjustment",
};

type Row = {
  id: string;
  kind: string;
  amountPaise: number;
  balanceAfter: number;
  bookingId: string | null;
  note: string | null;
  createdAt: Date;
};

/** Wallet statement, shared by the admin and agent dashboards. */
export function LedgerTable({ rows, pnrs, linkBase }: { rows: Row[]; pnrs: Map<string, string>; linkBase?: string }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500">No wallet activity yet.</p>;
  return (
    <Table head={["When (IST)", "What", "Booking / note", "Amount", "Balance"]}>
      {rows.map((l) => {
        const pnr = l.bookingId ? pnrs.get(l.bookingId) : undefined;
        return (
          <tr key={l.id}>
            <td className={`${td} whitespace-nowrap`}>
              {l.createdAt.toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </td>
            <td className={td}>{KIND[l.kind] ?? l.kind}</td>
            <td className={td}>
              {pnr && linkBase ? (
                <Link href={`${linkBase}${pnr}`} className="font-mono text-brand-800 hover:underline">
                  {pnr}
                </Link>
              ) : (
                (pnr ?? l.note)
              )}
              {pnr && l.note && l.note !== pnr && <span className="text-slate-500"> · {l.note}</span>}
            </td>
            <td className={`${td} tabular-nums font-semibold ${l.amountPaise < 0 ? "text-red-700" : "text-leaf-700"}`}>
              {l.amountPaise < 0 ? "−" : "+"}
              {formatPaise(Math.abs(l.amountPaise))}
            </td>
            <td className={`${td} tabular-nums`}>{formatPaise(l.balanceAfter)}</td>
          </tr>
        );
      })}
    </Table>
  );
}
