import { NextResponse } from "next/server";
import type { Agent } from "@/generated/prisma/client";
import { dictFor } from "@/i18n";
import { BookingError } from "@/lib/booking";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/site";
import { istInstant } from "@/lib/time";
import { agentForApiKey } from "@/lib/wallet";

/** Partner API helpers. JSON in, JSON out, amounts in paise, times in ISO 8601 (UTC). */

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { ...CORS, "cache-control": "no-store" } });
}

export function fail(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status, headers: CORS });
}

export const preflight = () => new Response(null, { status: 204, headers: CORS });

/** Run a handler as the agent that owns the Bearer key. */
export async function withAgent(req: Request, handler: (agent: Agent) => Promise<Response>) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
  const agent = await agentForApiKey(key);
  if (!agent) return fail(401, "unauthorized", "Send a valid API key as 'Authorization: Bearer evgo_live_…'.");
  try {
    return await handler(agent);
  } catch (e) {
    if (e instanceof BookingError) {
      const text = dictFor("en").errors[e.code] ?? e.code;
      const message = text.replace(/\{(\w+)\}/g, (_, k) => String(e.vars?.[k] ?? ""));
      const status = e.code === "walletLow" ? 402 : e.code === "notFound" ? 404 : 409;
      return fail(status, e.code, message);
    }
    console.error("[api]", e);
    return fail(
      500,
      "internal",
      "Something went wrong on our side. Try again; booking calls are safe to retry with the same reference.",
    );
  }
}

/** A booking as partners see it. Only ever called with the partner's own bookings. */
export async function bookingJson(bookingId: string) {
  const b = await db.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: {
      seats: { orderBy: { seatCode: "asc" } },
      trip: { include: { schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } } } },
    },
  });
  const date = b.trip.serviceDate.toISOString().slice(0, 10);
  const at = (seq: number) => {
    const rs = b.trip.schedule.route.stops.find((s) => s.sequence === seq)!;
    return {
      stop: rs.stop.slug,
      name: rs.stop.name,
      city: rs.stop.city,
      landmark: rs.stop.landmark,
      time: istInstant(date, b.trip.schedule.departMinutes + rs.offsetMinutes).toISOString(),
    };
  };
  return {
    pnr: b.pnr,
    reference: b.partnerRef,
    status: b.status,
    tripStatus: b.trip.status,
    scheduleId: b.trip.scheduleId,
    date,
    route: b.trip.schedule.route.code,
    board: at(b.fromSeq),
    drop: at(b.toSeq),
    passengers: b.seats.map((s) => ({
      seat: s.seatCode,
      name: s.passengerName,
      age: s.passengerAge,
      gender: s.passengerGender,
      farePaise: s.farePaise,
    })),
    contact: { phone: b.contactPhone, email: b.contactEmail },
    flexi: b.flexi,
    totalPaise: b.totalPaise,
    commissionPaise: b.agentCommissionPaise,
    refundPaise: b.refundPaise,
    ticketUrl: `${siteUrl()}/booking/${b.pnr}?t=${b.accessToken}`,
    createdAt: b.createdAt.toISOString(),
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
  };
}
