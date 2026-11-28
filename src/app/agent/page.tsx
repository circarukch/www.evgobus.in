import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revokeOwnKeyAction } from "@/app/agent/actions";
import { ApiKeyForm } from "@/components/ApiKeyForm";
import { LedgerTable } from "@/components/LedgerTable";
import { Card, PageTitle, Pill, STATUS_TONE, Stat, Table, btn, td } from "@/components/admin/ui";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDay, formatTime, istDateString, istInstant } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Agent dashboard", robots: { index: false } };

export default async function AgentDashboard() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/agent");
  if (user.role !== "AGENT" || !user.agentId) notFound();
  const agentId = user.agentId;
  const monthStart = istInstant(`${istDateString().slice(0, 8)}01`, 0);

  const [agent, month, bookings, ledger, keys] = await Promise.all([
    db.agent.findUniqueOrThrow({ where: { id: agentId } }),
    db.booking.aggregate({
      where: { agentId, status: { in: ["CONFIRMED", "COMPLETED"] }, createdAt: { gte: monthStart } },
      _sum: { totalPaise: true, agentCommissionPaise: true },
      _count: true,
    }),
    db.booking.findMany({
      where: { agentId, status: { not: "EXPIRED" } },
      include: {
        seats: { select: { seatCode: true, passengerName: true } },
        trip: { include: { schedule: { include: { route: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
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
  const available = agent.balancePaise + agent.creditLimitPaise;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <PageTitle title={agent.name} sub={`Agent dashboard · ${agent.commissionBps / 100}% commission on fares`}>
        <Link href="/" className={btn}>
          Book a ticket
        </Link>
      </PageTitle>
      {!agent.active && (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          Your account is paused. Contact EVGO to start selling again.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Wallet balance"
          value={formatPaise(agent.balancePaise)}
          hint={agent.creditLimitPaise ? `${formatPaise(available)} available with credit` : "Prepaid"}
        />
        <Stat
          label="Sold this month"
          value={formatPaise(month._sum.totalPaise ?? 0)}
          hint={`${month._count} bookings`}
        />
        <Stat label="Commission this month" value={formatPaise(month._sum.agentCommissionPaise ?? 0)} />
        <Stat label="API keys" value={String(keys.length)} hint="for your own website or app" />
      </div>

      <p className="mt-4 rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-950">
        To sell: search and pick seats as usual, enter your customer&apos;s mobile number, then choose{" "}
        <b>Pay from wallet</b>. The customer gets the ticket by SMS, WhatsApp and email. To add money, transfer to EVGO
        and send the reference to your account manager.
      </p>

      <Card title="Recent bookings" className="mt-5">
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings yet.</p>
        ) : (
          <Table head={["PNR", "Travel", "Passengers", "Price", "Your commission", "Status"]}>
            {bookings.map((b) => {
              const date = b.trip.serviceDate.toISOString().slice(0, 10);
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
                  </td>
                  <td className={td}>
                    {formatDay(date)} {formatTime(istInstant(date, b.trip.schedule.departMinutes))}
                    <p className="text-xs text-slate-500">{b.trip.schedule.route.name}</p>
                  </td>
                  <td className={td}>{b.seats.map((s) => `${s.seatCode} ${s.passengerName}`).join(", ")}</td>
                  <td className={`${td} tabular-nums`}>{formatPaise(b.totalPaise)}</td>
                  <td className={`${td} tabular-nums`}>{b.walletPaid ? formatPaise(b.agentCommissionPaise) : "—"}</td>
                  <td className={td}>
                    <Pill tone={STATUS_TONE[b.status]}>{b.status.replace("_", " ").toLowerCase()}</Pill>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_24rem]">
        <Card title="Wallet statement">
          <LedgerTable rows={ledger} pnrs={pnrs} />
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
    </div>
  );
}
