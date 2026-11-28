import { randomInt } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { MilesKind } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { istDateString } from "@/lib/time";

/**
 * EVGO Miles. Customers earn on fares they travel, spend them as ₹1 each at
 * checkout, and climb tiers by trips taken in the last 12 months.
 */

export const TIERS = [
  { name: "Green", minTrips: 0, multiplier: 1, perks: ["1 mile for every ₹10 of fare"] },
  { name: "Silver", minTrips: 6, multiplier: 1.25, perks: ["1.25× miles on every trip"] },
  {
    name: "Gold",
    minTrips: 15,
    multiplier: 1.5,
    perks: ["1.5× miles on every trip", "No fee to change your travel date"],
  },
] as const;
export type Tier = (typeof TIERS)[number];

/** Share of the seat fares that miles can pay for. */
export const MAX_REDEEM_SHARE = 0.2;
export const REFERRAL_MILES = 100;
export const REF_COOKIE = "evgo_ref";
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type Tx = Prisma.TransactionClient;

async function post(
  tx: Tx,
  userId: string,
  kind: MilesKind,
  miles: number,
  extra: { bookingId?: string; note?: string } = {},
) {
  const user = await tx.user.update({ where: { id: userId }, data: { milesBalance: { increment: miles } } });
  await tx.milesLedger.create({ data: { userId, kind, miles, balanceAfter: user.milesBalance, ...extra } });
  return user.milesBalance;
}

const lockUser = (tx: Tx, userId: string) => tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

/** Trips travelled (or confirmed and due) in the last 12 months. */
export async function tripsThisYear(userId: string) {
  const since = new Date(Date.parse(`${istDateString()}T00:00:00Z`) - 365 * 86_400_000);
  return db.booking.count({
    where: {
      userId,
      agentId: null,
      status: { in: ["CONFIRMED", "COMPLETED"] },
      trip: { serviceDate: { gte: since } },
    },
  });
}

export function tierForTrips(trips: number): Tier {
  return [...TIERS].reverse().find((t) => trips >= t.minTrips)!;
}

export async function tierFor(userId: string | null | undefined) {
  if (!userId) return TIERS[0];
  return tierForTrips(await tripsThisYear(userId));
}

export function nextTier(trips: number) {
  return TIERS.find((t) => t.minTrips > trips) ?? null;
}

/** Miles for a booking's seat fares (paise) at a tier. */
export function milesFor(seatFaresPaise: number, tier: Tier) {
  return Math.floor((seatFaresPaise / 1000) * tier.multiplier);
}

/** The most miles this booking can take: 20% of the fares, and no more than the customer has. */
export function redeemLimit(seatFaresPaise: number, balance: number) {
  return Math.max(0, Math.min(balance, Math.floor((seatFaresPaise * MAX_REDEEM_SHARE) / 100)));
}

/**
 * Credit miles once a customer booking is confirmed (not agent sales: the
 * agent earns commission instead). Idempotent. Also pays referral bonuses on
 * a referred customer's first trip.
 */
export async function earnForBooking(bookingId: string) {
  const b = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { seats: true, user: true } });
  if (!b.userId || b.agentId || b.status !== "CONFIRMED" || b.milesEarned > 0) return 0;
  const fares = b.seats.reduce((n, s) => n + s.farePaise, 0);
  // Earn only on the part of the fare paid in money (not miles or a pass).
  const earnBase = Math.max(0, fares - b.milesUsed * 100 - b.passDiscountPaise);
  const tier = await tierFor(b.userId);
  const miles = milesFor(earnBase, tier);

  await db.$transaction(async (tx) => {
    await lockUser(tx, b.userId!);
    const fresh = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    if (fresh.milesEarned > 0) return;
    if (miles > 0) {
      await post(tx, b.userId!, "EARN", miles, { bookingId, note: `${b.pnr} · ${tier.name}` });
      await tx.booking.update({ where: { id: bookingId }, data: { milesEarned: miles } });
    }
    // Referral: both sides get a bonus on the newcomer's first confirmed trip.
    const referrerId = b.user?.referredById;
    if (referrerId) {
      const already = await tx.milesLedger.count({ where: { userId: b.userId!, kind: "REFERRAL" } });
      const firstTrip =
        (await tx.booking.count({ where: { userId: b.userId!, status: { in: ["CONFIRMED", "COMPLETED"] } } })) === 1;
      if (!already && firstTrip) {
        await post(tx, b.userId!, "REFERRAL", REFERRAL_MILES, {
          bookingId,
          note: "Welcome bonus for joining with a friend's link",
        });
        await lockUser(tx, referrerId);
        await post(tx, referrerId, "REFERRAL", REFERRAL_MILES, { bookingId, note: "A friend took their first trip" });
      }
    }
  });
  return miles;
}

/** Spend miles on a held booking. Replaces any miles already applied to it. */
export async function applyMiles(bookingId: string, userId: string, requested: number) {
  return db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { seats: true } });
    if (b.userId !== userId || b.agentId) throw new Error("not yours");
    if (b.status !== "PENDING_PAYMENT" || !b.holdExpiresAt || b.holdExpiresAt <= new Date())
      throw new Error("not pending");
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    const fares = b.seats.reduce((n, s) => n + s.farePaise, 0);
    const available = user.milesBalance + b.milesUsed;
    // Never more than what's left to pay (a pass may already cover most of it).
    const payable = Math.floor(b.totalPaise / 100) + b.milesUsed;
    const miles = Math.max(0, Math.min(Math.floor(requested), redeemLimit(fares, available), payable));
    const delta = miles - b.milesUsed;
    if (delta === 0) return miles;
    await post(tx, userId, delta > 0 ? "REDEEM" : "RETURN", -delta, { bookingId, note: b.pnr });
    await tx.booking.update({
      where: { id: bookingId },
      data: { milesUsed: miles, totalPaise: { decrement: delta * 100 } },
    });
    // A checkout order for the old amount can't be reused.
    await tx.payment.updateMany({ where: { bookingId, status: "CREATED" }, data: { status: "FAILED" } });
    return miles;
  });
}

/**
 * After a cancellation: give back the share of spent miles matching the
 * refund, and take back the miles the trip earned.
 */
export async function settleMilesOnCancel(tx: Tx, bookingId: string, refundShare: number) {
  const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  if (!b.userId || b.milesReturned) return;
  await lockUser(tx, b.userId);
  const back = Math.round(b.milesUsed * Math.min(1, Math.max(0, refundShare)));
  if (back > 0) await post(tx, b.userId, "RETURN", back, { bookingId, note: `${b.pnr} cancelled` });
  if (b.milesEarned > 0) {
    // Never take the balance below zero; miles already spent stay spent.
    const user = await tx.user.findUniqueOrThrow({ where: { id: b.userId } });
    const take = Math.min(b.milesEarned, user.milesBalance);
    if (take > 0) await post(tx, b.userId, "REVERSE", -take, { bookingId, note: `${b.pnr} cancelled` });
  }
  await tx.booking.update({ where: { id: bookingId }, data: { milesReturned: true } });
}

/** Holds that lapsed with miles on them give the miles back. Run when showing a balance. */
export async function releaseLapsedMiles(userId: string) {
  const lapsed = await db.booking.findMany({
    where: {
      userId,
      milesUsed: { gt: 0 },
      milesReturned: false,
      OR: [{ status: "EXPIRED" }, { status: "PENDING_PAYMENT", holdExpiresAt: { lt: new Date() } }],
    },
    select: { id: true },
  });
  for (const { id } of lapsed) {
    await db.$transaction((tx) => settleMilesOnCancel(tx, id, 1));
  }
}

export async function ensureReferralCode(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.referralCode) return user.referralCode;
  for (let i = 0; i < 5; i++) {
    let code = "";
    for (let j = 0; j < 6; j++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
    try {
      await db.user.update({ where: { id: userId }, data: { referralCode: code } });
      return code;
    } catch {
      // Clash with another code: try again.
    }
  }
  throw new Error("Could not make a referral code");
}

/** Link a brand-new customer to whoever referred them. No-ops for anyone who has already booked. */
export async function attachReferral(userId: string, code: string | undefined) {
  if (!code) return;
  const [user, referrer] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, include: { _count: { select: { bookings: true } } } }),
    db.user.findUnique({ where: { referralCode: code.toUpperCase() } }),
  ]);
  if (!user || !referrer || referrer.id === user.id || user.referredById) return;
  if (user._count.bookings > 1) return;
  await db.user.update({ where: { id: userId }, data: { referredById: referrer.id } });
}
