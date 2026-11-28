import { notFound, redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, istDateString, istInstant, isValidDateString } from "@/lib/time";

/** Gate an agent dashboard page. */
export async function requireAgentPage(next = "/agent") {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (user.role !== "AGENT" || !user.agentId) notFound();
  const agent = await db.agent.findUniqueOrThrow({ where: { id: user.agentId } });
  return { user, agent, agentId: agent.id };
}

/** Group and corporate bookings: up to this many seats under one PNR. */
export const MAX_BULK_SEATS = 60;

export type ActivityView = "bookings" | "cancellations" | "wallet";
export type ActivityFilter = {
  view: ActivityView;
  from: string;
  to: string;
  /** For bookings: filter on the booking date or the travel date. */
  by: "booked" | "travel";
  q: string;
  kind: string;
};

const LEDGER_KINDS = ["TOPUP", "BOOKING", "COMMISSION", "REFUND", "COMMISSION_REVERSAL", "ADJUSTMENT"];

export function parseActivityFilter(sp: Record<string, string | undefined>): ActivityFilter {
  const today = istDateString();
  let to = isValidDateString(sp.to) ? sp.to : today;
  let from = isValidDateString(sp.from) ? sp.from : addDays(to, -29);
  if (from > to) [from, to] = [to, from];
  if (addDays(from, 366) < to) from = addDays(to, -366);
  const view = sp.view === "cancellations" || sp.view === "wallet" ? sp.view : "bookings";
  return {
    view,
    from,
    to,
    by: sp.by === "travel" ? "travel" : "booked",
    q: (sp.q ?? "").trim().slice(0, 60),
    kind: LEDGER_KINDS.includes(sp.kind ?? "") ? sp.kind! : "",
  };
}

export function activityQuery(f: ActivityFilter) {
  const p = new URLSearchParams({ view: f.view, from: f.from, to: f.to });
  if (f.by !== "booked") p.set("by", f.by);
  if (f.q) p.set("q", f.q);
  if (f.kind) p.set("kind", f.kind);
  return p.toString();
}

const range = (f: ActivityFilter) => ({ gte: istInstant(f.from, 0), lt: istInstant(addDays(f.to, 1), 0) });

function search(q: string): Prisma.BookingWhereInput {
  if (!q) return {};
  const digits = q.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return {
    OR: [
      { pnr: { contains: q.toUpperCase() } },
      { groupName: { contains: q, mode: "insensitive" } },
      { partnerRef: { contains: q } },
      { seats: { some: { passengerName: { contains: q, mode: "insensitive" } } } },
      ...(digits.length >= 4 ? [{ contactPhone: { contains: digits } }] : []),
    ],
  };
}

/** Bookings or cancellations for the activity view and its CSV. */
export async function agentBookings(agentId: string, f: ActivityFilter, take = 500) {
  const where: Prisma.BookingWhereInput =
    f.view === "cancellations"
      ? { agentId, status: "CANCELLED", cancelledAt: range(f), ...search(f.q) }
      : {
          agentId,
          status: { notIn: ["EXPIRED", "PENDING_PAYMENT"] },
          ...(f.by === "travel"
            ? { trip: { serviceDate: { gte: new Date(`${f.from}T00:00:00Z`), lte: new Date(`${f.to}T00:00:00Z`) } } }
            : { createdAt: range(f) }),
          ...search(f.q),
        };
  return db.booking.findMany({
    where,
    include: {
      seats: { select: { seatCode: true, passengerName: true, farePaise: true }, orderBy: { seatCode: "asc" } },
      trip: {
        include: {
          schedule: { include: { route: { include: { stops: { include: { stop: true } }, operator: true } } } },
        },
      },
    },
    orderBy: f.view === "cancellations" ? { cancelledAt: "desc" } : { createdAt: "desc" },
    take,
  });
}

export async function agentLedger(agentId: string, f: ActivityFilter, take = 1000) {
  const rows = await db.agentLedger.findMany({
    where: {
      agentId,
      createdAt: range(f),
      ...(f.kind ? { kind: f.kind as Prisma.EnumLedgerKindFilter["equals"] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take,
  });
  const pnrs = new Map(
    (
      await db.booking.findMany({
        where: { id: { in: rows.flatMap((l) => (l.bookingId ? [l.bookingId] : [])) } },
        select: { id: true, pnr: true },
      })
    ).map((b) => [b.id, b.pnr]),
  );
  return { rows, pnrs };
}

/** Headline numbers for the period, from the wallet statement (what actually moved). */
export async function agentTotals(agentId: string, f: ActivityFilter) {
  const sums = await db.agentLedger.groupBy({
    by: ["kind"],
    where: { agentId, createdAt: range(f) },
    _sum: { amountPaise: true },
    _count: true,
  });
  const get = (k: string) => sums.find((s) => s.kind === k)?._sum.amountPaise ?? 0;
  const cancelled = await db.booking.count({ where: { agentId, status: "CANCELLED", cancelledAt: range(f) } });
  const sold = await db.booking.aggregate({
    where: { agentId, status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED", "RESCHEDULED"] }, createdAt: range(f) },
    _count: true,
  });
  const seats = await db.bookingSeat.count({
    where: {
      booking: { agentId, status: { in: ["CONFIRMED", "COMPLETED", "CANCELLED", "RESCHEDULED"] }, createdAt: range(f) },
    },
  });
  return {
    bookings: sold._count,
    seats,
    salesPaise: -get("BOOKING"),
    commissionPaise: get("COMMISSION") + get("COMMISSION_REVERSAL"),
    refundsPaise: get("REFUND"),
    topupsPaise: get("TOPUP"),
    cancelled,
  };
}
