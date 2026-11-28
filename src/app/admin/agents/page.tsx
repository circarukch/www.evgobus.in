import type { Metadata } from "next";
import Link from "next/link";
import { createAgentAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, Table, btn, input, label, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { istDateString, istInstant } from "@/lib/time";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Agents & partners" };

export default async function AgentsPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireAdmin("/admin/agents");
  const sp = await searchParams;
  const monthStart = istInstant(`${istDateString().slice(0, 8)}01`, 0);
  const agents = await db.agent.findMany({
    include: {
      _count: {
        select: {
          bookings: { where: { status: "CONFIRMED", createdAt: { gte: monthStart } } },
          apiKeys: { where: { revokedAt: null } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return (
    <>
      <PageTitle
        title="Agents & partners"
        sub="Travel agents sell on the site; partners sell through the API. Both pay from a prepaid wallet."
      />
      <Flash ok={sp.ok} error={sp.error} />

      <Card>
        {agents.length === 0 ? (
          <p className="text-sm text-slate-500">No agents yet. Add the first one below.</p>
        ) : (
          <Table head={["Agent", "Wallet", "Commission", "Sold this month", "API", "Status"]}>
            {agents.map((a) => (
              <tr key={a.id}>
                <td className={td}>
                  <Link href={`/admin/agents/${a.id}`} className="font-bold text-brand-900 hover:underline">
                    {a.name}
                  </Link>
                  <p className="text-xs text-slate-500">{a.contactPhone}</p>
                </td>
                <td className={`${td} tabular-nums ${a.balancePaise < 0 ? "text-red-700" : ""}`}>
                  {formatPaise(a.balancePaise)}
                  {a.creditLimitPaise > 0 && (
                    <p className="text-xs text-slate-500">credit {formatPaise(a.creditLimitPaise)}</p>
                  )}
                </td>
                <td className={td}>{a.commissionBps / 100}%</td>
                <td className={td}>{a._count.bookings} bookings</td>
                <td className={td}>{a._count.apiKeys ? `${a._count.apiKeys} key(s)` : "—"}</td>
                <td className={td}>{a.active ? <Pill tone="green">Active</Pill> : <Pill>Paused</Pill>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title="Add an agent or partner" className="mt-5">
        <form action={createAgentAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={label}>
            Business name
            <input name="name" required placeholder="Sai Travels, Guntur" className={input} />
          </label>
          <label className={label}>
            Mobile (they log in with it)
            <input name="phone" required inputMode="tel" placeholder="98765 43210" className={input} />
          </label>
          <label className={label}>
            Email
            <input name="email" type="email" className={input} />
          </label>
          <label className={label}>
            Commission on fares, %
            <input name="commission" defaultValue="5" inputMode="decimal" className={input} />
          </label>
          <label className={label}>
            Credit limit, ₹ (0 = prepaid only)
            <input name="creditLimit" defaultValue="0" inputMode="numeric" className={input} />
          </label>
          <button className={`${btn} self-end`}>Add agent</button>
        </form>
      </Card>
    </>
  );
}
