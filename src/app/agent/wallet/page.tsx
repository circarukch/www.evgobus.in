import type { Metadata } from "next";
import Link from "next/link";
import { revokeOwnKeyAction } from "@/app/agent/actions";
import { ApiKeyForm } from "@/components/ApiKeyForm";
import { LedgerTable } from "@/components/LedgerTable";
import { Card, PageTitle, Stat } from "@/components/admin/ui";
import { requireAgentPage } from "@/lib/agent";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";

export const metadata: Metadata = { title: "Wallet & API" };

export default async function AgentWallet() {
  const { agent, agentId } = await requireAgentPage("/agent/wallet");
  const [ledger, keys] = await Promise.all([
    db.agentLedger.findMany({ where: { agentId }, orderBy: { createdAt: "desc" }, take: 25 }),
    db.apiKey.findMany({ where: { agentId, revokedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const pnrs = new Map(
    (
      await db.booking.findMany({
        where: { id: { in: ledger.flatMap((l) => (l.bookingId ? [l.bookingId] : [])) } },
        select: { id: true, pnr: true },
      })
    ).map((b) => [b.id, b.pnr]),
  );
  return (
    <>
      <PageTitle title="Wallet & API" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Balance" value={formatPaise(agent.balancePaise)} />
        <Stat label="Credit limit" value={formatPaise(agent.creditLimitPaise)} hint="how far below zero you can go" />
        <Stat label="Available to spend" value={formatPaise(agent.balancePaise + agent.creditLimitPaise)} />
      </div>
      <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-950">
        To add money, transfer to EVGO and send the reference to your account manager. It shows here once added.
      </p>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_24rem]">
        <Card title="Latest wallet movements">
          <LedgerTable rows={ledger} pnrs={pnrs} />
          <Link
            href="/agent/activity?view=wallet"
            className="mt-3 inline-block text-sm font-semibold text-brand-800 hover:underline"
          >
            Full statement with filters →
          </Link>
        </Card>
        <Card title="API keys">
          <p className="mb-3 text-sm text-slate-600">
            Sell EVGO tickets on your own site or app.{" "}
            <Link href="/developers" className="font-semibold text-brand-800 hover:underline">
              Read the API guide
            </Link>
            .
          </p>
          <ApiKeyForm />
          <ul className="mt-4 grid gap-2 text-sm">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-2">
                <span>
                  <code className="text-xs">{k.prefix}…</code> {k.name}
                  <span className="block text-xs text-slate-500">
                    {k.lastUsedAt
                      ? `last used ${k.lastUsedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`
                      : "never used"}
                  </span>
                </span>
                <form action={revokeOwnKeyAction}>
                  <input type="hidden" name="keyId" value={k.id} />
                  <button className="text-xs font-semibold text-red-700 hover:underline">Revoke</button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
