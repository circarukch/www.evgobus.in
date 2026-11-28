import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { Card, PageTitle, Pill, STATUS_TONE, Table, btnGhost, input, label, td } from "@/components/admin/ui";
import { normalisePhone } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { requireOperator } from "@/lib/operators";
import { formatDay, formatTime, istInstant, isValidDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings" };

type SP = Promise<{ q?: string; date?: string; status?: string; route?: string }>;
const STATUSES = ["CONFIRMED", "CANCELLED", "COMPLETED", "RESCHEDULED"] as const;

export default async function OperatorBookings({ searchParams }: { searchParams: SP }) {
  const { operatorId } = await requireOperator("/operator/bookings");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const phone = normalisePhone(q);
  const status = STATUSES.find((s) => s === sp.status);
  const routes = await db.route.findMany({ where: { operatorId }, orderBy: { code: "asc" } });

  const where: Prisma.BookingWhereInput = {
    trip: {
      schedule: { route: { operatorId, ...(sp.route ? { id: sp.route } : {}) } },
      ...(isValidDateString(sp.date) ? { serviceDate: new Date(`${sp.date}T00:00:00Z`) } : {}),
    },
    status: status ?? { notIn: ["EXPIRED", "PENDING_PAYMENT"] },
    ...(phone
      ? { contactPhone: phone }
      : q
        ? {
            OR: [
              { pnr: { contains: q.toUpperCase() } },
              { seats: { some: { passengerName: { contains: q, mode: "insensitive" } } } },
            ],
          }
        : {}),
  };
  const bookings = await db.booking.findMany({
    where,
    include: {
      seats: { select: { seatCode: true, passengerName: true }, orderBy: { seatCode: "asc" } },
      agent: { select: { name: true } },
      trip: { include: { schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <>
      <PageTitle title="Bookings" sub="Tickets sold on your buses, newest first." />
      <Card className="mb-5">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto_auto] lg:items-end">
          <label className={label}>
            PNR, passenger or phone
            <input name="q" defaultValue={q} className={input} placeholder="EV7K2M9Q or 98765…" />
          </label>
          <label className={label}>
            Travel date
            <input type="date" name="date" defaultValue={sp.date ?? ""} className={`${input} lg:w-40`} />
          </label>
          <label className={label}>
            Route
            <select name="route" defaultValue={sp.route ?? ""} className={input}>
              <option value="">All routes</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Status
            <select name="status" defaultValue={status ?? ""} className={input}>
              <option value="">Any</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button className={btnGhost}>Filter</button>
            <Link
              href="/operator/bookings"
              className="self-center text-sm font-semibold text-brand-800 hover:underline"
            >
              Clear
            </Link>
          </div>
        </form>
      </Card>

      <Card title={`${bookings.length}${bookings.length === 100 ? "+" : ""} bookings`}>
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">No bookings match.</p>
        ) : (
          <Table head={["PNR", "Travel", "From → To", "Passengers", "Price", "Sold by", "Status"]}>
            {bookings.map((b) => {
              const date = b.trip.serviceDate.toISOString().slice(0, 10);
              const stop = (seq: number) => b.trip.schedule.route.stops.find((s) => s.sequence === seq)?.stop.name;
              return (
                <tr key={b.id}>
                  <td className={td}>
                    <Link
                      href={`/operator/departures/${b.tripId}`}
                      className="font-mono font-bold text-brand-900 hover:underline"
                    >
                      {b.pnr}
                    </Link>
                    <p className="text-xs text-slate-500">{b.contactPhone}</p>
                  </td>
                  <td className={td}>
                    {formatDay(date)} {formatTime(istInstant(date, b.trip.schedule.departMinutes))}
                    <p className="text-xs text-slate-500">{b.trip.schedule.route.code}</p>
                  </td>
                  <td className={td}>
                    {stop(b.fromSeq)} → {stop(b.toSeq)}
                  </td>
                  <td className={td}>
                    {b.groupName && <p className="text-xs font-semibold text-brand-800">{b.groupName}</p>}
                    {b.seats.length > 3
                      ? `${b.seats.length} seats: ${b.seats.map((s) => s.seatCode).join(", ")}`
                      : b.seats.map((s) => `${s.seatCode} ${s.passengerName}`).join(", ")}
                  </td>
                  <td className={`${td} tabular-nums`}>{formatPaise(b.totalPaise)}</td>
                  <td className={td}>{b.agent?.name ?? (b.source === "web" ? "Website" : b.source)}</td>
                  <td className={td}>
                    <Pill tone={STATUS_TONE[b.status]}>{b.status.replace("_", " ").toLowerCase()}</Pill>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
