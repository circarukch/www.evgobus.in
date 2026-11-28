import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageTitle, Table, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Audit log" };

const PAGE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  await requireAdmin("/admin/audit");
  const { before } = await searchParams;
  const cursor = before ? new Date(before) : null;
  const rows = await db.auditLog.findMany({
    where: cursor && !Number.isNaN(cursor.getTime()) ? { createdAt: { lt: cursor } } : {},
    include: { user: { select: { phone: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: PAGE,
  });
  const bookingPnrs = new Map(
    (
      await db.booking.findMany({
        where: { id: { in: rows.filter((r) => r.entity === "Booking" && r.entityId).map((r) => r.entityId!) } },
        select: { id: true, pnr: true },
      })
    ).map((b) => [b.id, b.pnr]),
  );

  return (
    <>
      <PageTitle title="Audit log" sub="Every change made by staff, newest first" />
      <Card>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet.</p>
        ) : (
          <Table head={["When (IST)", "Who", "What", "Details"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={`${td} whitespace-nowrap`}>
                  {r.createdAt.toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </td>
                <td className={td}>{r.user.name ?? r.user.phone}</td>
                <td className={td}>
                  <b>{r.action}</b>
                  {r.entity === "Booking" && r.entityId && bookingPnrs.has(r.entityId) && (
                    <>
                      {" "}
                      <Link
                        href={`/admin/bookings/${bookingPnrs.get(r.entityId)}`}
                        className="font-mono text-brand-800 hover:underline"
                      >
                        {bookingPnrs.get(r.entityId)}
                      </Link>
                    </>
                  )}
                </td>
                <td className={`${td} max-w-md break-words font-mono text-xs text-slate-600`}>
                  {r.detail ? JSON.stringify(r.detail) : ""}
                </td>
              </tr>
            ))}
          </Table>
        )}
        {rows.length === PAGE && (
          <Link
            href={`/admin/audit?before=${rows[rows.length - 1].createdAt.toISOString()}`}
            className="mt-3 inline-block text-sm font-semibold text-brand-800 hover:underline"
          >
            Older →
          </Link>
        )}
      </Card>
    </>
  );
}
