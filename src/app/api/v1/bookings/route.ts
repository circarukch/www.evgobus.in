import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { bookingJson, fail, ok, preflight, withAgent } from "@/lib/api";
import { BookingError, bookingSchema, createHeldBooking } from "@/lib/booking";
import { db } from "@/lib/db";
import { payFromWallet } from "@/lib/wallet";

export const OPTIONS = preflight;

const body = z.object({
  reference: z.string().trim().min(1).max(64).optional(),
  scheduleId: z.string(),
  date: z.string(),
  from: z.string(),
  to: z.string(),
  contact: z.object({ phone: z.string(), email: z.string().optional() }),
  passengers: z.array(z.object({ seat: z.string(), name: z.string(), age: z.number(), gender: z.string() })),
  flexi: z.boolean().optional(),
});

/** Latest 100 of your bookings, newest first. ?date=YYYY-MM-DD filters by travel date. */
export function GET(req: Request) {
  return withAgent(req, async (agent) => {
    const date = new URL(req.url).searchParams.get("date");
    const rows = await db.booking.findMany({
      where: {
        agentId: agent.id,
        status: { not: "EXPIRED" },
        ...(date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { trip: { serviceDate: new Date(`${date}T00:00:00Z`) } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true },
    });
    return ok({ bookings: await Promise.all(rows.map((r) => bookingJson(r.id))) });
  });
}

/**
 * Book and pay from your wallet in one call. Send a `reference` (your order
 * id): repeating a call with the same reference returns the first booking
 * instead of booking twice.
 */
export function POST(req: Request) {
  return withAgent(req, async (agent) => {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return fail(400, "badJson", "Send a JSON body.");
    }
    const shape = body.safeParse(raw);
    if (!shape.success)
      return fail(400, "badRequest", shape.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    const b = shape.data;

    if (b.reference) {
      const existing = await db.booking.findUnique({
        where: { agentId_partnerRef: { agentId: agent.id, partnerRef: b.reference } },
      });
      if (existing && existing.status !== "EXPIRED") return ok(await bookingJson(existing.id));
      if (existing) await db.booking.update({ where: { id: existing.id }, data: { partnerRef: null } });
    }

    const input = bookingSchema.safeParse({
      scheduleId: b.scheduleId,
      serviceDate: b.date,
      from: b.from,
      to: b.to,
      phone: b.contact.phone,
      email: b.contact.email ?? "",
      flexi: b.flexi ?? false,
      locale: "en",
      passengers: b.passengers,
    });
    if (!input.success)
      return fail(400, "badRequest", input.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));

    let held;
    try {
      held = await createHeldBooking(input.data, { agentId: agent.id, partnerRef: b.reference, source: "api" });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && b.reference) {
        const winner = await db.booking.findUnique({
          where: { agentId_partnerRef: { agentId: agent.id, partnerRef: b.reference } },
        });
        if (winner) return ok(await bookingJson(winner.id));
      }
      throw e;
    }

    try {
      const outcome = await payFromWallet(held.id, agent.id);
      if (outcome === "refund")
        throw new BookingError("seatTaken", { seats: input.data.passengers.map((p) => p.seat).join(", ") });
    } catch (e) {
      // Release the seats; nothing was charged (or it was put straight back).
      await db.booking.updateMany({
        where: { id: held.id, status: "PENDING_PAYMENT" },
        data: { status: "EXPIRED", holdExpiresAt: null },
      });
      throw e;
    }
    return ok(await bookingJson(held.id), 201);
  });
}
