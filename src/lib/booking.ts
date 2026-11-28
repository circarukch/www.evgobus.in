import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { ErrorCode } from "@/i18n";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { earnForBooking, settleMilesOnCancel } from "@/lib/miles";
import { settlePassOnCancel } from "@/lib/passes";
import { refundToWallet } from "@/lib/wallet";
import { background } from "@/lib/background";
import { sendBookingCancelled, sendBookingConfirmed } from "@/lib/notify";
import { refundPayment, razorpayConfigured } from "@/lib/razorpay";
import { notifyWaitlist } from "@/lib/waitlist";
import {
  BOOKING_CUTOFF_MINUTES,
  HOLD_MINUTES,
  MAX_SEATS_PER_BOOKING,
  activeSeatFilter,
  getTripContext,
  seatCodes,
} from "@/lib/trips";

/** Tailpipe CO₂ a diesel coach emits per passenger-km (approx. 27 g). */
const DIESEL_COACH_KG_CO2_PER_PKM = 0.027;

export function co2SavedKg(distanceKm: number, passengers: number) {
  return Math.round(distanceKm * passengers * DIESEL_COACH_KG_CO2_PER_PKM * 10) / 10;
}

// PNRs avoid look-alike characters (0/O, 1/I/L) so they can be read over the phone.
const PNR_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newPnr() {
  let s = "EV";
  for (let i = 0; i < 6; i++) s += PNR_ALPHABET[randomInt(PNR_ALPHABET.length)];
  return s;
}

/** A problem the customer can act on. `code` is a key of the errors dictionary. */
export class BookingError extends Error {
  constructor(
    public code: ErrorCode,
    public vars: Record<string, string | number> = {},
  ) {
    super(code);
  }
}

/** Flexi add-on price per seat: one free date change. */
export const FLEXI_PAISE_PER_SEAT = 4900;

export const passengerSchema = z.object({
  seat: z.string().min(1).max(8),
  name: z.string().trim().min(2, "name").max(60),
  age: z.coerce.number().int().min(1, "age").max(110, "age"),
  gender: z.enum(["F", "M", "X"]),
});

export const bookingSchema = z.object({
  scheduleId: z.string().min(1),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  from: z.string().min(1),
  to: z.string().min(1),
  phone: z
    .string()
    .transform((s) => s.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "phone")),
  email: z.union([z.literal(""), z.string().trim().email("email")]).optional(),
  passengers: z.array(passengerSchema).min(1, "pickSeat").max(MAX_SEATS_PER_BOOKING),
  flexi: z.boolean().default(false),
  locale: z.enum(["en", "te", "hi"]).default("en"),
});

export type BookingInput = z.infer<typeof bookingSchema>;

/** Lock the trip row so two people can't grab the same seat at once. */
async function lockTrip(tx: Prisma.TransactionClient, tripId: string) {
  await tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${tripId} FOR UPDATE`;
}

async function takenSeats(
  tx: Prisma.TransactionClient,
  tripId: string,
  fromSeq: number,
  toSeq: number,
  excludeBookingId?: string,
) {
  const seats = await tx.bookingSeat.findMany({
    where: {
      tripId,
      fromSeq: { lt: toSeq },
      toSeq: { gt: fromSeq },
      booking: { ...activeSeatFilter(), ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}) },
    },
    select: { seatCode: true },
  });
  return new Set(seats.map((s) => s.seatCode));
}

/**
 * Find or create the dated trip row. Two first bookings for the same bus can
 * race here, so a lost insert falls back to reading the winner's row.
 */
export async function ensureTrip(scheduleId: string, serviceDate: Date, departAt: Date) {
  const where = { scheduleId_serviceDate: { scheduleId, serviceDate } };
  const existing = await db.trip.findUnique({ where, select: { id: true } });
  if (existing) return existing.id;
  try {
    const created = await db.trip.create({ data: { scheduleId, serviceDate, departAt }, select: { id: true } });
    return created.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return (await db.trip.findUniqueOrThrow({ where, select: { id: true } })).id;
    }
    throw e;
  }
}

/**
 * Reserve seats for HOLD_MINUTES while the customer pays. A reschedule passes
 * the booking it replaces and what to charge (a fee, or nothing with Flexi).
 */
export async function createHeldBooking(
  input: BookingInput,
  opts: {
    rescheduledFromId?: string;
    chargePaise?: number;
    agentId?: string;
    partnerRef?: string;
    source?: string;
    groupName?: string;
  } = {},
) {
  const ctx = await getTripContext(input.scheduleId, input.serviceDate, input.from, input.to);
  if (!ctx) throw new BookingError("busGone");
  if (ctx.board.slug !== input.from || ctx.drop.slug !== input.to) {
    throw new BookingError("pointsMismatch");
  }
  if (!ctx.bookingOpen) {
    throw new BookingError("cutoff", { min: BOOKING_CUTOFF_MINUTES });
  }

  const codes = input.passengers.map((p) => p.seat);
  if (new Set(codes).size !== codes.length) throw new BookingError("dupSeat");
  const valid = new Set(seatCodes(ctx.seatMap));
  if (codes.some((c) => !valid.has(c))) throw new BookingError("badSeat");

  const serviceDate = new Date(`${input.serviceDate}T00:00:00Z`);
  const departAt = ctx.stops[0].at;
  const phone = input.phone;

  const tripId = await ensureTrip(input.scheduleId, serviceDate, departAt);

  return db.$transaction(async (tx) => {
    await lockTrip(tx, tripId);
    const trip = await tx.trip.findUniqueOrThrow({ where: { id: tripId } });
    if (trip.status === "CANCELLED") throw new BookingError("tripCancelled");

    const taken = await takenSeats(tx, trip.id, ctx.board.sequence, ctx.drop.sequence);
    const clash = codes.filter((c) => taken.has(c));
    if (clash.length) {
      throw new BookingError("seatTaken", { seats: clash.join(", ") });
    }

    const user = await tx.user.upsert({
      where: { phone },
      update: input.email ? { email: input.email } : {},
      create: { phone, email: input.email || null, name: input.passengers[0].name },
    });

    return tx.booking.create({
      data: {
        pnr: newPnr(),
        accessToken: randomBytes(18).toString("base64url"),
        tripId: trip.id,
        userId: user.id,
        fromStopId: ctx.board.stopId,
        toStopId: ctx.drop.stopId,
        fromSeq: ctx.board.sequence,
        toSeq: ctx.drop.sequence,
        contactPhone: phone,
        contactEmail: input.email || null,
        totalPaise:
          opts.chargePaise ?? (ctx.farePaise + (input.flexi ? FLEXI_PAISE_PER_SEAT : 0)) * input.passengers.length,
        flexi: input.flexi,
        locale: input.locale,
        flexiPaise: input.flexi ? FLEXI_PAISE_PER_SEAT * input.passengers.length : 0,
        rescheduledFromId: opts.rescheduledFromId,
        agentId: opts.agentId,
        partnerRef: opts.partnerRef,
        groupName: opts.groupName || null,
        source: opts.source ?? (opts.agentId ? "agent" : "web"),
        holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
        seats: {
          create: input.passengers.map((p) => ({
            tripId: trip.id,
            seatCode: p.seat,
            fromSeq: ctx.board.sequence,
            toSeq: ctx.drop.sequence,
            passengerName: p.name,
            passengerAge: p.age,
            passengerGender: p.gender,
            farePaise: ctx.farePaise,
          })),
        },
      },
    });
  });
}

/**
 * Mark a booking paid. Idempotent: the checkout callback and the webhook can
 * both call it. If the hold expired and someone else took a seat meanwhile,
 * the booking is not confirmed and the payment is refunded in full.
 */
export async function confirmPaidBooking(opts: {
  bookingId: string;
  /** null when nothing was charged (a free Flexi date change). */
  providerOrderId: string | null;
  providerPaymentId: string | null;
  raw?: unknown;
}) {
  const outcome = await db.$transaction(async (tx) => {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: opts.bookingId }, include: { seats: true } });
    await lockTrip(tx, booking.tripId);

    if (opts.providerOrderId) {
      await tx.payment.update({
        where: { providerOrderId: opts.providerOrderId },
        data: {
          status: "CAPTURED",
          providerPaymentId: opts.providerPaymentId,
          raw: (opts.raw ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
    }

    if (booking.status === "CONFIRMED") return "already" as const;

    const taken = await takenSeats(tx, booking.tripId, booking.fromSeq, booking.toSeq, booking.id);
    const lost = booking.status === "CANCELLED" || booking.seats.some((s) => taken.has(s.seatCode));
    if (lost) {
      await tx.booking.update({ where: { id: booking.id }, data: { status: "EXPIRED" } });
      return "refund" as const;
    }
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: "CONFIRMED", holdExpiresAt: null },
    });
    if (booking.rescheduledFromId) {
      await tx.booking.update({ where: { id: booking.rescheduledFromId }, data: { status: "RESCHEDULED" } });
    }
    return "confirmed" as const;
  });

  if (outcome === "confirmed") {
    background(async () => {
      await earnForBooking(opts.bookingId);
      await sendBookingConfirmed(opts.bookingId);
      const b = await db.booking.findUniqueOrThrow({ where: { id: opts.bookingId } });
      if (b.rescheduledFromId) await notifyWaitlist(b.rescheduledFromId);
    });
  }

  if (outcome === "refund" && opts.providerOrderId && opts.providerPaymentId && razorpayConfigured()) {
    const booking = await db.booking.findUniqueOrThrow({ where: { id: opts.bookingId } });
    const refund = await refundPayment(opts.providerPaymentId, booking.totalPaise, {
      pnr: booking.pnr,
      reason: "seat no longer available",
    });
    await db.payment.update({
      where: { providerOrderId: opts.providerOrderId },
      data: { status: "REFUNDED", providerRefundId: refund.id },
    });
    await db.booking.update({ where: { id: booking.id }, data: { refundPaise: booking.totalPaise } });
  }
  return outcome;
}

/** Refund share by how long before departure the customer cancels. */
export function refundPolicy(departAt: Date, now = new Date()) {
  // Applies to seat fares; Flexi and change fees are not refunded.
  const hours = (departAt.getTime() - now.getTime()) / 3_600_000;
  if (hours >= 24) return { percent: 90, label: "90% refund (24 hours or more before departure)" };
  if (hours >= 6) return { percent: 50, label: "50% refund (6 to 24 hours before departure)" };
  return { percent: 0, label: "No refund within 6 hours of departure" };
}

/** Seat fares, excluding Flexi and change fees, which are not refundable. */
function refundableBase(seats: { farePaise: number }[]) {
  return seats.reduce((sum, s) => sum + s.farePaise, 0);
}

/**
 * Captured payments behind a booking, newest first. A rescheduled booking's
 * fare was paid on the booking it replaced, so walk back along that chain.
 */
async function chainPayments(bookingId: string) {
  const payments = [];
  let id: string | null = bookingId;
  while (id) {
    const b: {
      rescheduledFromId: string | null;
      payments: { id: string; amountPaise: number; providerPaymentId: string | null }[];
    } = await db.booking.findUniqueOrThrow({
      where: { id },
      select: { rescheduledFromId: true, payments: { where: { status: "CAPTURED" }, orderBy: { createdAt: "desc" } } },
    });
    payments.push(...b.payments);
    id = b.rescheduledFromId;
  }
  return payments;
}

export type CancelOptions = {
  /** Staff: refund every seat fare plus Flexi, whatever the timing. */
  full?: boolean;
  /** Staff: allow after the boarding time (e.g. a breakdown). */
  force?: boolean;
  /** Tell the waitlist that seats freed up. Off when the whole trip is cancelled. */
  notifyWaitlist?: boolean;
  reason?: string;
};

export async function cancelBooking(bookingId: string, boardAt: Date, opts: CancelOptions = {}) {
  const tellWaitlist = opts.notifyWaitlist ?? true;
  const booking = await db.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { seats: true } });
  if (booking.status === "PENDING_PAYMENT") {
    await db.booking.update({
      where: { id: bookingId },
      data: { status: "CANCELLED", cancelledAt: new Date(), holdExpiresAt: null },
    });
    await db.$transaction(async (tx) => {
      await settleMilesOnCancel(tx, bookingId, 1);
      await settlePassOnCancel(tx, bookingId, 1);
    });
    if (tellWaitlist) background(() => notifyWaitlist(bookingId));
    return { refundPaise: 0 };
  }
  if (booking.status !== "CONFIRMED") throw new BookingError("cantCancel");
  if (!opts.force && boardAt.getTime() <= Date.now()) throw new BookingError("departed");

  // Fares paid with miles come back as miles, not money.
  // Pass discounts aren't refunded as money either (a commuter ride goes back on the pass).
  const cashFares = Math.max(0, refundableBase(booking.seats) - booking.milesUsed * 100 - booking.passDiscountPaise);
  const share = opts.full ? 1 : refundPolicy(boardAt).percent / 100;
  const refundPaise = opts.full ? cashFares + booking.flexiPaise : Math.floor(cashFares * share);

  await db.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "CANCELLED", cancelledAt: new Date(), refundPaise },
    });
    // Agent wallet bookings are refunded to the wallet, not to a card.
    if (booking.walletPaid) await refundToWallet(tx, booking, refundPaise, refundableBase(booking.seats));
    await settleMilesOnCancel(tx, bookingId, share);
    await settlePassOnCancel(tx, bookingId, share);
  });

  if (refundPaise > 0 && !booking.walletPaid && razorpayConfigured()) {
    let remaining = refundPaise;
    for (const payment of await chainPayments(bookingId)) {
      if (remaining <= 0 || !payment.providerPaymentId) continue;
      const amount = Math.min(remaining, payment.amountPaise);
      const refund = await refundPayment(payment.providerPaymentId, amount, {
        pnr: booking.pnr,
        reason: opts.reason ?? "customer cancellation",
      });
      await db.payment.update({ where: { id: payment.id }, data: { status: "REFUNDED", providerRefundId: refund.id } });
      remaining -= amount;
    }
  }

  background(async () => {
    await sendBookingCancelled(bookingId);
    if (tellWaitlist) await notifyWaitlist(bookingId);
  });
  return { refundPaise };
}

/** Load a booking only when the caller holds its secret link token. */
export async function getBookingForCustomer(pnr: string, token: string | undefined) {
  if (!token) return null;
  const booking = await db.booking.findUnique({
    where: { pnr: pnr.toUpperCase() },
    include: {
      seats: { orderBy: { seatCode: "asc" } },
      payments: { orderBy: { createdAt: "desc" } },
      trip: {
        include: {
          schedule: {
            include: { route: { include: { stops: { include: { stop: true }, orderBy: { sequence: "asc" } } } } },
          },
          bus: true,
        },
      },
    },
  });
  if (!booking) return null;
  const a = Buffer.from(booking.accessToken);
  const b = Buffer.from(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return booking;
}
