import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addAgentUserAction, revokeKeyAction, updateAgentAction, walletAction } from "@/app/admin/actions";
import { LedgerTable } from "@/components/LedgerTable";
import { Card, Flash, PageTitle, Pill, Stat, btn, btnGhost, input, label } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Agent" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> };

export default async function AgentPage({ params, searchParams }: Props) {
  const { id } = await params;
  await requireAdmin(`/admin/agents/${id}`);
  const sp = await searchParams;
  const agent = await db.agent.findUnique({
    where: { id },
    include: {
      users: { orderBy: { createdAt: "asc" } },
      apiKeys: { orderBy: { createdAt: "desc" } },
      ledger: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!agent) notFound();
  const sold = await db.booking.aggregate({
    where: { agentId: id, status: { in: ["CONFIRMED", "COMPLETED"] } },
    _sum: { totalPaise: true, agentCommissionPaise: true },
    _count: true,
  });
  const pnrs = new Map(
    (
      await db.booking.findMany({
        where: { id: { in: agent.ledger.flatMap((l) => (l.bookingId ? [l.bookingId] : [])) } },
        select: { id: true, pnr: true },
      })
    ).map((b) => [b.id, b.pnr]),
  );

  return (
    <>
      <PageTitle title={agent.name} sub={[agent.contactPhone, agent.contactEmail].filter(Boolean).join(" · ")}>
        {agent.active ? <Pill tone="green">Active</Pill> : <Pill>Paused</Pill>}
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />
      <p className="mb-4 text-sm">
        <Link href="/admin/agents" className="font-semibold text-brand-800 hover:underline">
          ← All agents
        </Link>
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Wallet"
          value={formatPaise(agent.balancePaise)}
          hint={agent.creditLimitPaise ? `credit limit ${formatPaise(agent.creditLimitPaise)}` : "prepaid"}
        />
        <Stat label="Live bookings" value={String(sold._count)} />
        <Stat label="Sales" value={formatPaise(sold._sum.totalPaise ?? 0)} />
        <Stat
          label="Commission earned"
          value={formatPaise(sold._sum.agentCommissionPaise ?? 0)}
          hint={`${agent.commissionBps / 100}% of fares`}
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Top up or adjust wallet">
          <form action={walletAction} className="grid gap-3">
            <input type="hidden" name="agentId" value={agent.id} />
            <label className={label}>
              Type
              <select name="kind" className={input}>
                <option value="TOPUP">Top-up (money received)</option>
                <option value="ADJUSTMENT">Adjustment (+ or −)</option>
              </select>
            </label>
            <label className={label}>
              Amount, ₹
              <input name="amount" required inputMode="decimal" placeholder="10000" className={input} />
            </label>
            <label className={label}>
              Note
              <input name="note" required placeholder="UPI ref / bank UTR" className={input} />
            </label>
            <button className={btn}>Update wallet</button>
          </form>
        </Card>

        <Card title="Terms">
          <form action={updateAgentAction} className="grid gap-3">
            <input type="hidden" name="agentId" value={agent.id} />
            <label className={label}>
              Commission on fares, %
              <input name="commission" defaultValue={agent.commissionBps / 100} inputMode="decimal" className={input} />
            </label>
            <label className={label}>
              Credit limit, ₹
              <input
                name="creditLimit"
                defaultValue={agent.creditLimitPaise / 100}
                inputMode="numeric"
                className={input}
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={agent.active} className="size-5" /> Active (can sell)
            </label>
            <button className={btnGhost}>Save terms</button>
          </form>
        </Card>

        <Card title="Logins and API keys">
          <ul className="grid gap-1 text-sm">
            {agent.users.map((u) => (
              <li key={u.id}>
                {u.phone} {u.name && <span className="text-slate-500">· {u.name}</span>}
              </li>
            ))}
          </ul>
          <form action={addAgentUserAction} className="mt-3 flex gap-2">
            <input type="hidden" name="agentId" value={agent.id} />
            <input name="phone" required inputMode="tel" placeholder="Add a login number" className={input} />
            <button className={btnGhost}>Add</button>
          </form>
          <ul className="mt-4 grid gap-2 text-sm">
            {agent.apiKeys.length === 0 && <li className="text-slate-500">No API keys. The agent creates them.</li>}
            {agent.apiKeys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-2">
                <span>
                  <code className="text-xs">{k.prefix}…</code> {k.name}
                  <span className="block text-xs text-slate-500">
                    {k.revokedAt
                      ? "revoked"
                      : k.lastUsedAt
                        ? `used ${k.lastUsedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
                        : "never used"}
                  </span>
                </span>
                {!k.revokedAt && (
                  <form action={revokeKeyAction}>
                    <input type="hidden" name="keyId" value={k.id} />
                    <button className="text-xs font-semibold text-red-700 hover:underline">Revoke</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Statement (latest 50)" className="mt-5">
        <LedgerTable rows={agent.ledger} pnrs={pnrs} linkBase="/admin/bookings/" />
      </Card>
    </>
  );
}
