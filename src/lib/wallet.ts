import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { LedgerKind } from "@/generated/prisma/enums";
import { BookingError, confirmPaidBooking } from "@/lib/booking";
import { db } from "@/lib/db";

type Tx = Prisma.TransactionClient;

async function lockAgent(tx: Tx, agentId: string) {
  await tx.$queryRaw`SELECT id FROM "Agent" WHERE id = ${agentId} FOR UPDATE`;
  return tx.agent.findUniqueOrThrow({ where: { id: agentId } });
}

/** Move money in or out of a wallet and write the statement line. Call inside a transaction. */
async function post(
  tx: Tx,
  agentId: string,
  kind: LedgerKind,
  amountPaise: number,
  extra: { bookingId?: string; note?: string; createdById?: string } = {},
) {
  const agent = await tx.agent.update({
    where: { id: agentId },
    data: { balancePaise: { increment: amountPaise } },
  });
  await tx.agentLedger.create({
    data: { agentId, kind, amountPaise, balanceAfter: agent.balancePaise, ...extra },
  });
  return agent.balancePaise;
}

/** Commission on seat fares only (not Flexi or fees). */
export function commissionFor(seatFaresPaise: number, bps: number) {
  return Math.floor((seatFaresPaise * bps) / 10_000);
}

/** Staff top-up (positive) or correction (either sign). */
export async function adjustWallet(
  agentId: string,
  amountPaise: number,
  kind: "TOPUP" | "ADJUSTMENT",
  note: string,
  staffId: string,
) {
  if (!Number.isInteger(amountPaise) || amountPaise === 0) throw new Error("amount");
  return db.$transaction(async (tx) => {
    await lockAgent(tx, agentId);
    return post(tx, agentId, kind, amountPaise, { note, createdById: staffId });
  });
}

/**
 * Pay a held booking from the agent's wallet. The agent is charged the full
 * price and credited commission straight away, so the statement shows both.
 * If the seats were lost while held, the money goes straight back.
 */
export async function payFromWallet(bookingId: string, agentId: string) {
  const charged = await db.$transaction(async (tx) => {
    const agent = await lockAgent(tx, agentId);
    if (!agent.active) throw new BookingError("agentInactive");
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { seats: true } });
    if (booking.agentId !== agentId) throw new BookingError("notFound");
    if (booking.status === "CONFIRMED") return null;
    if (booking.status !== "PENDING_PAYMENT" || !booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) {
      throw new BookingError("holdExpired");
    }
    const fares = booking.seats.reduce((n, s) => n + s.farePaise, 0);
    const commission = commissionFor(fares, agent.commissionBps);
    const net = booking.totalPaise - commission;
    if (agent.balancePaise - net < -agent.creditLimitPaise) throw new BookingError("walletLow");

    await post(tx, agentId, "BOOKING", -booking.totalPaise, { bookingId, note: booking.pnr });
    if (commission > 0) await post(tx, agentId, "COMMISSION", commission, { bookingId, note: booking.pnr });
    await tx.booking.update({
      where: { id: bookingId },
      data: { walletPaid: true, agentCommissionPaise: commission },
    });
    return { total: booking.totalPaise, commission, pnr: booking.pnr };
  });
  if (!charged) return "already" as const;

  const outcome = await confirmPaidBooking({ bookingId, providerOrderId: null, providerPaymentId: null });
  if (outcome === "refund") {
    await db.$transaction(async (tx) => {
      await lockAgent(tx, agentId);
      await post(tx, agentId, "REFUND", charged.total, { bookingId, note: `${charged.pnr} seats lost while held` });
      if (charged.commission > 0) {
        await post(tx, agentId, "COMMISSION_REVERSAL", -charged.commission, { bookingId, note: charged.pnr });
      }
      await tx.booking.update({ where: { id: bookingId }, data: { refundPaise: charged.total } });
    });
  }
  return outcome;
}

/**
 * Put a cancelled wallet booking's refund back in the wallet, taking back the
 * matching share of commission.
 */
export async function refundToWallet(
  tx: Tx,
  booking: { id: string; pnr: string; agentId: string | null; agentCommissionPaise: number },
  refundPaise: number,
  seatFaresPaise: number,
) {
  if (!booking.agentId || refundPaise <= 0) return;
  await lockAgent(tx, booking.agentId);
  await post(tx, booking.agentId, "REFUND", refundPaise, { bookingId: booking.id, note: booking.pnr });
  const share = seatFaresPaise > 0 ? Math.min(1, refundPaise / seatFaresPaise) : 1;
  const clawback = Math.round(booking.agentCommissionPaise * share);
  if (clawback > 0) {
    await post(tx, booking.agentId, "COMMISSION_REVERSAL", -clawback, { bookingId: booking.id, note: booking.pnr });
  }
}

// ---------- API keys ----------

const KEY_PREFIX = "evgo_live_";
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Returns the full key once; only its hash is stored. */
export async function createApiKey(agentId: string, name: string) {
  const key = KEY_PREFIX + randomBytes(24).toString("base64url");
  await db.apiKey.create({
    data: {
      agentId,
      name: name.slice(0, 60) || "API key",
      prefix: key.slice(0, KEY_PREFIX.length + 6),
      hash: hashKey(key),
    },
  });
  return key;
}

export async function agentForApiKey(key: string | null) {
  if (!key?.startsWith(KEY_PREFIX)) return null;
  const row = await db.apiKey.findUnique({ where: { hash: hashKey(key) }, include: { agent: true } });
  if (!row || row.revokedAt || !row.agent.active) return null;
  // Touch at most once a minute to keep writes down.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.apiKey.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
  }
  return row.agent;
}
