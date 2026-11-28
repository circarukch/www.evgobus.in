import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageTitle, Pill, STATUS_TONE, Stat, Table, btn, btnGhost, td } from "@/components/admin/ui";
import { requireAgentPage } from "@/lib/agent";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDay, formatTime, istDateString, istInstant } from "@/lib/time";

export const metadata: Metadata = { title: "Overview" };

export default async function AgentDashboard() {
  const { agent, agentId } = await requireAgentPage();
  const today = istDateString();
  const monthStart = istInstant(`${today.slice(0, 8)}01`, 0);

  const [month, bookings, upcoming] = await Promise.all([
    db.booking.aggregate({
      where: { agentId, status: { in: ["CONFIRMED", "COMPLETED"] }, createdAt: { gte: monthStart } },
      _sum: { totalPaise: true, agentCommissionPaise: true },
      _count: true,
    }),
    db.booking.findMany({
      where: { agentId, status: { notIn: ["EXPIRED", "PENDING_PAYMENT"] } },
      include: {
        seats: { select: { seatCode: true, passengerName: true } },
        trip: { include: { schedule: { include: { route: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    db.booking.count({
      where: { agentId, status: "CONFIRMED", trip: { serviceDate: { gte: new Date(`${today}T00:00:00Z`) } } },
    }),
  ]);
  const available = agent.balancePaise + agent.creditLimitPaise;

  return (
    <>
      <PageTitle title="Overview" sub={`${agent.commissionBps / 100}% commission on seat fares`}>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className={btnGhost}>
            Book a ticket
          </Link>
          <Link href="/agent/bulk" className={btn}>
            Bulk booking
          </Link>
        </div>
      </PageTitle>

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
        <Stat label="Upcoming trips" value={String(upcoming)} hint="confirmed bookings not yet travelled" />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Link
          href="/agent/bulk"
          className="rounded-2xl bg-gradient-to-br from-brand-50 to-leaf-50 p-4 ring-1 ring-leaf-500/20 hover:ring-brand-700"
        >
          <p className="font-bold text-brand-950">Group or corporate booking</p>
          <p className="mt-1 text-sm text-slate-600">
            Book up to 60 seats on one ticket. Paste names from Excel, let us pick seats together, pay from your wallet.
          </p>
        </Link>
        <Link href="/agent/activity" className="rounded-2xl bg-white p-4 ring-1 ring-slate-900/5 hover:ring-brand-700">
          <p className="font-bold text-brand-950">Activity and exports</p>
          <p className="mt-1 text-sm text-slate-600">
            Bookings, cancellations, refunds, commission and wallet movements, with filters and Excel download.
          </p>
        </Link>
      </div>

      <Card title="Latest bookings" className="mt-5">
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings yet.</p>
        ) : (
          <Table head={["PNR", "Travel", "Passengers", "Price", "Commission", "Status"]}>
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
                  <td className={td}>
                    {b.groupName && <p className="text-xs font-semibold text-brand-800">{b.groupName}</p>}
                    {b.seats.length > 3
                      ? `${b.seats.length} passengers`
                      : b.seats.map((s) => `${s.seatCode} ${s.passengerName}`).join(", ")}
                  </td>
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
        <Link href="/agent/activity" className={`${btnGhost} mt-3`}>
          See all activity
        </Link>
      </Card>
    </>
  );
}
