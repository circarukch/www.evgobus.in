"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { BookingError, cancelBooking, ensureTrip } from "@/lib/booking";
import { normalisePhone } from "@/lib/auth";
import { db } from "@/lib/db";
import { background } from "@/lib/background";
import { sendBookingConfirmed } from "@/lib/notify";
import { adjustWallet } from "@/lib/wallet";
import { PassError, reviewPass } from "@/lib/passes";
import { audit, boardingTime, requireAdmin, requireStaff, rupeesToPaise } from "@/lib/staff";
import { isValidDateString, istInstant, parseTime } from "@/lib/time";
import { errorText } from "@/i18n";
import { HOUSE_OPERATOR_ID, VIEW_AS_COOKIE } from "@/lib/operators";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Back to the page with a one-line result for the flash banner. */
function done(path: string, msg: string, kind: "ok" | "error" = "ok"): never {
  revalidatePath("/admin", "layout");
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${kind}=${encodeURIComponent(msg)}`);
}

// ---------- Trips ----------

export async function assignBusAction(form: FormData) {
  const user = await requireStaff();
  const scheduleId = str(form, "scheduleId");
  const date = str(form, "date");
  const busId = str(form, "busId") || null;
  const back = `/admin/trips?date=${date}`;
  const schedule = await db.schedule.findUnique({ where: { id: scheduleId } });
  if (!schedule || !isValidDateString(date)) done(back, "Unknown departure", "error");
  if (busId) {
    const clash = await db.trip.findFirst({
      where: {
        busId,
        serviceDate: new Date(`${date}T00:00:00Z`),
        scheduleId: { not: scheduleId },
        status: { not: "CANCELLED" },
      },
      include: { schedule: true },
    });
    // A bus can do more than one run a day, so this is a warning, not a block.
    if (clash) {
      const tripId = await ensureTrip(
        scheduleId,
        new Date(`${date}T00:00:00Z`),
        istInstant(date, schedule!.departMinutes),
      );
      await db.trip.update({ where: { id: tripId }, data: { busId } });
      await audit(user.id, "trip.assignBus", "Trip", tripId, { busId, date });
      done(back, `Bus assigned. Note: it is also on the ${clash.schedule.label ?? "other"} run that day.`);
    }
  }
  const tripId = await ensureTrip(scheduleId, new Date(`${date}T00:00:00Z`), istInstant(date, schedule!.departMinutes));
  await db.trip.update({ where: { id: tripId }, data: { busId } });
  await audit(user.id, "trip.assignBus", "Trip", tripId, { busId, date });
  done(back, busId ? "Bus assigned" : "Bus removed");
}

/** Cancel a whole departure: every passenger gets a full refund and a message. */
export async function cancelTripAction(form: FormData) {
  const user = await requireStaff();
  const scheduleId = str(form, "scheduleId");
  const date = str(form, "date");
  const reason = str(form, "reason").slice(0, 200);
  const back = `/admin/trips?date=${date}`;
  if (str(form, "confirm") !== "CANCEL") done(back, "Type CANCEL to confirm", "error");
  if (!reason) done(back, "Give a reason (it goes in the audit log)", "error");
  const schedule = await db.schedule.findUnique({
    where: { id: scheduleId },
    include: { route: { include: { stops: true } } },
  });
  if (!schedule || !isValidDateString(date)) done(back, "Unknown departure", "error");
  const serviceDate = new Date(`${date}T00:00:00Z`);
  const tripId = await ensureTrip(scheduleId, serviceDate, istInstant(date, schedule!.departMinutes));
  await db.trip.update({ where: { id: tripId }, data: { status: "CANCELLED", note: reason } });

  const bookings = await db.booking.findMany({
    where: { tripId, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } },
  });
  let refunded = 0;
  let failed = 0;
  for (const b of bookings) {
    try {
      const boardAt = boardingTime(serviceDate, schedule!.departMinutes, schedule!.route.stops, b.fromSeq);
      const r = await cancelBooking(b.id, boardAt, {
        full: true,
        force: true,
        notifyWaitlist: false,
        reason: "trip cancelled by EVGO",
      });
      refunded += r.refundPaise;
    } catch (e) {
      failed++;
      console.error("[admin] cancel booking on trip", b.pnr, e);
    }
  }
  await audit(user.id, "trip.cancel", "Trip", tripId, {
    date,
    reason,
    bookings: bookings.length,
    refundedPaise: refunded,
    failed,
  });
  done(
    back,
    failed
      ? `Trip cancelled. ${bookings.length - failed} bookings refunded, ${failed} failed: check the bookings page.`
      : bookings.length === 0
        ? "Trip cancelled. It had no bookings."
        : `Trip cancelled. ${bookings.length} booking${bookings.length === 1 ? "" : "s"} cancelled with full refunds and passengers messaged.`,
    failed ? "error" : "ok",
  );
}

export async function reopenTripAction(form: FormData) {
  const user = await requireStaff();
  const tripId = str(form, "tripId");
  const trip = await db.trip.update({ where: { id: tripId }, data: { status: "SCHEDULED", note: null } });
  await audit(user.id, "trip.reopen", "Trip", tripId);
  done(`/admin/trips?date=${trip.serviceDate.toISOString().slice(0, 10)}`, "Trip open for sale again");
}

// ---------- Bookings ----------

export async function staffCancelBookingAction(form: FormData) {
  const user = await requireStaff();
  const pnr = str(form, "pnr").toUpperCase();
  const full = str(form, "mode") === "full";
  const back = `/admin/bookings/${pnr}`;
  const b = await db.booking.findUnique({
    where: { pnr },
    include: { trip: { include: { schedule: { include: { route: { include: { stops: true } } } } } } },
  });
  if (!b) done("/admin/bookings", "Booking not found", "error");
  const boardAt = boardingTime(
    b!.trip.serviceDate,
    b!.trip.schedule.departMinutes,
    b!.trip.schedule.route.stops,
    b!.fromSeq,
  );
  try {
    const r = await cancelBooking(b!.id, boardAt, {
      full,
      force: full,
      reason: str(form, "reason") || "cancelled by EVGO staff",
    });
    await audit(user.id, full ? "booking.cancelFull" : "booking.cancel", "Booking", b!.id, {
      pnr,
      refundPaise: r.refundPaise,
      reason: str(form, "reason"),
    });
  } catch (e) {
    if (e instanceof BookingError) done(back, await errorText(e.code, e.vars), "error");
    throw e;
  }
  done(back, "Booking cancelled and passenger messaged");
}

export async function resendTicketAction(form: FormData) {
  const user = await requireStaff();
  const pnr = str(form, "pnr").toUpperCase();
  const b = await db.booking.findUnique({ where: { pnr } });
  if (!b || b.status !== "CONFIRMED") done(`/admin/bookings/${pnr}`, "Only confirmed tickets can be resent", "error");
  background(() => sendBookingConfirmed(b!.id));
  await audit(user.id, "booking.resend", "Booking", b!.id, { pnr });
  done(`/admin/bookings/${pnr}`, "Ticket sent again by SMS, WhatsApp and email");
}

// ---------- Routes, stops and fares (admin only) ----------

export async function updateRouteStopsAction(form: FormData) {
  const user = await requireAdmin();
  const routeId = str(form, "routeId");
  const back = `/admin/routes/${routeId}`;
  const stops = await db.routeStop.findMany({ where: { routeId }, orderBy: { sequence: "asc" } });
  const changes = [];
  let last = -1;
  for (const rs of stops) {
    const offset = Number(str(form, `offset_${rs.id}`));
    const halt = Number(str(form, `halt_${rs.id}`) || 0);
    const km = Number(str(form, `km_${rs.id}`));
    if (![offset, halt, km].every((n) => Number.isInteger(n) && n >= 0))
      done(back, "Times and distances must be whole numbers", "error");
    if (offset < last) done(back, "Each stop must be reached after the one before it", "error");
    last = offset + halt;
    const data = {
      offsetMinutes: offset,
      haltMinutes: halt,
      distanceKm: km,
      canBoard: form.get(`board_${rs.id}`) === "on",
      canDrop: form.get(`drop_${rs.id}`) === "on",
    };
    changes.push(db.routeStop.update({ where: { id: rs.id }, data }));
  }
  await db.$transaction(changes);
  const maxKm = Math.max(...stops.map((s) => Number(str(form, `km_${s.id}`))));
  await db.route.update({ where: { id: routeId }, data: { distanceKm: maxKm } });
  await audit(user.id, "route.updateStops", "Route", routeId);
  done(back, "Timetable saved. New timings apply to every departure on this route, including booked ones.");
}

export async function updateFaresAction(form: FormData) {
  const user = await requireAdmin();
  const routeId = str(form, "routeId");
  const back = `/admin/routes/${routeId}`;
  const ops = [];
  let changed = 0;
  for (const [key, value] of form.entries()) {
    const m = key.match(/^fare_(\w+)_(\w+)$/);
    if (!m) continue;
    const amountPaise = rupeesToPaise(value);
    const where = {
      routeId_fromStopId_toStopId_seatClass: { routeId, fromStopId: m[1], toStopId: m[2], seatClass: "STANDARD" },
    };
    if (amountPaise === null) {
      ops.push(db.fare.deleteMany({ where: where.routeId_fromStopId_toStopId_seatClass }));
    } else {
      ops.push(
        db.fare.upsert({
          where,
          update: { amountPaise },
          create: { routeId, fromStopId: m[1], toStopId: m[2], amountPaise },
        }),
      );
    }
    changed++;
  }
  await db.$transaction(ops);
  await audit(user.id, "route.updateFares", "Route", routeId, { pairs: changed });
  done(back, "Fares saved. They apply to new bookings; existing tickets keep the price paid.");
}

/** Fill every bookable pair from a per-km rate. */
export async function fareFormulaAction(form: FormData) {
  const user = await requireAdmin();
  const routeId = str(form, "routeId");
  const back = `/admin/routes/${routeId}`;
  const perKm = Number(str(form, "perKm"));
  const minRupees = Number(str(form, "min"));
  if (!(perKm > 0) || !(minRupees >= 0)) done(back, "Enter a rate per km and a minimum fare", "error");
  const stops = await db.routeStop.findMany({ where: { routeId }, orderBy: { sequence: "asc" } });
  await db.$transaction(async (tx) => {
    await tx.fare.deleteMany({ where: { routeId } });
    const data = [];
    for (const a of stops) {
      for (const b of stops) {
        if (b.sequence <= a.sequence || !a.canBoard || !b.canDrop) continue;
        const km = Math.abs(b.distanceKm - a.distanceKm);
        const rupees = Math.max(minRupees, Math.round((km * perKm) / 10) * 10);
        data.push({ routeId, fromStopId: a.stopId, toStopId: b.stopId, amountPaise: rupees * 100 });
      }
    }
    await tx.fare.createMany({ data });
  });
  await audit(user.id, "route.fareFormula", "Route", routeId, { perKm, minRupees });
  done(back, `All fares recalculated at ₹${perKm}/km, minimum ₹${minRupees}`);
}

export async function toggleRouteAction(form: FormData) {
  const user = await requireAdmin();
  const routeId = str(form, "routeId");
  const route = await db.route.findUniqueOrThrow({ where: { id: routeId } });
  await db.route.update({ where: { id: routeId }, data: { active: !route.active } });
  await audit(user.id, route.active ? "route.pause" : "route.resume", "Route", routeId);
  done(`/admin/routes/${routeId}`, route.active ? "Route paused: it no longer shows in search" : "Route live again");
}

export async function createStopAction(form: FormData) {
  const user = await requireAdmin();
  const name = str(form, "name");
  const city = str(form, "city");
  const slug = (str(form, "slug") || `${city}-${name}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!name || !city || !slug) done("/admin/routes", "Stop needs a name and a city", "error");
  try {
    const stop = await db.stop.create({
      data: { slug, name, city, landmark: str(form, "landmark") || null, isEvgoHub: form.get("hub") === "on" },
    });
    await audit(user.id, "stop.create", "Stop", stop.id, { slug });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      done("/admin/routes", `Stop code "${slug}" already exists`, "error");
    throw e;
  }
  done("/admin/routes", `Stop "${name}" added with code ${slug}`);
}

/**
 * New route from a list of stops, one per line:
 *   stop-code, minutes from start, km from start, board (y/n), drop (y/n)[, halt minutes]
 * Fares are filled from the per-km rate; edit them afterwards.
 */
export async function createRouteAction(form: FormData) {
  const user = await requireAdmin();
  const code = str(form, "code").toUpperCase();
  const origin = str(form, "origin");
  const dest = str(form, "dest");
  const perKm = Number(str(form, "perKm") || 2.2);
  const minRupees = Number(str(form, "min") || 150);
  const back = "/admin/routes";
  if (!/^[A-Z0-9-]{3,20}$/.test(code) || !origin || !dest)
    done(back, "Route needs a code (like GNT-VJA), origin and destination", "error");

  const lines = str(form, "stops")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) done(back, "A route needs at least two stops", "error");
  const known = new Map((await db.stop.findMany()).map((s) => [s.slug, s.id]));
  const yes = (v: string) => /^(y|yes|1|true)$/i.test(v);
  const parsed: {
    stopId: string;
    sequence: number;
    offsetMinutes: number;
    distanceKm: number;
    haltMinutes: number;
    canBoard: boolean;
    canDrop: boolean;
  }[] = [];
  for (const [i, line] of lines.entries()) {
    const [slug, offset, km, board, drop, halt] = line.split(",").map((x) => x.trim());
    if (!known.has(slug)) done(back, `Line ${i + 1}: no stop with code "${slug}". Add it first.`, "error");
    const o = Number(offset);
    const k = Number(km);
    if (!Number.isInteger(o) || !Number.isInteger(k) || o < 0 || k < 0)
      done(back, `Line ${i + 1}: minutes and km must be whole numbers`, "error");
    parsed.push({
      stopId: known.get(slug)!,
      sequence: i + 1,
      offsetMinutes: o,
      distanceKm: k,
      haltMinutes: Number(halt) || 0,
      canBoard: yes(board ?? "y"),
      canDrop: yes(drop ?? "y"),
    });
  }

  try {
    const route = await db.$transaction(async (tx) => {
      const route = await tx.route.create({
        data: {
          code,
          name: `${origin} → ${dest}`,
          originCity: origin,
          destCity: dest,
          distanceKm: Math.max(...parsed.map((p) => p.distanceKm)),
        },
      });
      await tx.routeStop.createMany({ data: parsed.map((p) => ({ ...p, routeId: route.id })) });
      const fares = [];
      for (const a of parsed)
        for (const b of parsed) {
          if (b.sequence <= a.sequence || !a.canBoard || !b.canDrop) continue;
          const rupees = Math.max(minRupees, Math.round((Math.abs(b.distanceKm - a.distanceKm) * perKm) / 10) * 10);
          fares.push({ routeId: route.id, fromStopId: a.stopId, toStopId: b.stopId, amountPaise: rupees * 100 });
        }
      await tx.fare.createMany({ data: fares });
      return route;
    });
    await audit(user.id, "route.create", "Route", route.id, { code, stops: parsed.length });
    done(`/admin/routes/${route.id}`, "Route created. Check the fares, then add departures under Schedules.");
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      done(back, `Route ${code} already exists, or a stop is listed twice`, "error");
    throw e;
  }
}

// ---------- Schedules and buses (admin and operator) ----------

export async function createScheduleAction(form: FormData) {
  const user = await requireStaff();
  const back = "/admin/schedules";
  const routeId = str(form, "routeId");
  const departMinutes = parseTime(str(form, "time"));
  const days = form
    .getAll("days")
    .map(Number)
    .filter((d) => d >= 1 && d <= 7);
  const validFrom = str(form, "validFrom");
  const validTo = str(form, "validTo");
  if (departMinutes === null) done(back, "Departure time must be like 06:30", "error");
  if (days.length === 0) done(back, "Pick at least one day", "error");
  if (!isValidDateString(validFrom) || (validTo && !isValidDateString(validTo))) done(back, "Check the dates", "error");
  const layout = await db.seatLayout.findFirst({ orderBy: { name: "asc" } });
  const route = await db.route.findUnique({ where: { id: routeId } });
  if (!route || !layout) done(back, "Pick a route", "error");
  const s = await db.schedule.create({
    data: {
      routeId,
      layoutId: str(form, "layoutId") || layout!.id,
      departMinutes: departMinutes!,
      daysOfWeek: days,
      validFrom: new Date(`${validFrom}T00:00:00Z`),
      validTo: validTo ? new Date(`${validTo}T00:00:00Z`) : null,
      label: `${route!.originCity} ${str(form, "time")}`,
    },
  });
  await audit(user.id, "schedule.create", "Schedule", s.id, { routeId, time: str(form, "time"), days });
  done(back, "Departure added. It is on sale now.");
}

export async function updateScheduleAction(form: FormData) {
  const user = await requireStaff();
  const id = str(form, "scheduleId");
  const back = "/admin/schedules";
  const s = await db.schedule.findUniqueOrThrow({ where: { id } });
  if (form.get("toggle") !== null) {
    await db.schedule.update({ where: { id }, data: { active: !s.active } });
    await audit(user.id, s.active ? "schedule.pause" : "schedule.resume", "Schedule", id);
    done(back, s.active ? "Departure paused. Existing bookings stay valid." : "Departure on sale again");
  }
  const days = form
    .getAll("days")
    .map(Number)
    .filter((d) => d >= 1 && d <= 7);
  const validTo = str(form, "validTo");
  if (days.length === 0) done(back, "Pick at least one day", "error");
  if (validTo && !isValidDateString(validTo)) done(back, "Check the end date", "error");
  await db.schedule.update({
    where: { id },
    data: { daysOfWeek: days, validTo: validTo ? new Date(`${validTo}T00:00:00Z`) : null },
  });
  await audit(user.id, "schedule.update", "Schedule", id, { days, validTo });
  done(back, "Departure updated");
}

export async function createBusAction(form: FormData) {
  const user = await requireStaff();
  const regNo = str(form, "regNo").toUpperCase().replace(/\s+/g, "");
  const name = str(form, "name") || regNo;
  const back = "/admin/buses";
  if (!/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(regNo))
    done(back, "Registration should look like AP39EV0005", "error");
  const layoutId = str(form, "layoutId");
  const amenities = str(form, "amenities")
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
  try {
    const bus = await db.bus.create({
      data: {
        regNo,
        name,
        layoutId,
        amenities,
        batteryKwh: Number(str(form, "batteryKwh")) || null,
        rangeKm: Number(str(form, "rangeKm")) || null,
      },
    });
    await audit(user.id, "bus.create", "Bus", bus.id, { regNo });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      done(back, `${regNo} is already in the fleet`, "error");
    throw e;
  }
  done(back, `${regNo} added to the fleet`);
}

export async function toggleBusAction(form: FormData) {
  const user = await requireStaff();
  const id = str(form, "busId");
  const bus = await db.bus.findUniqueOrThrow({ where: { id } });
  await db.bus.update({ where: { id }, data: { active: !bus.active } });
  await audit(user.id, bus.active ? "bus.retire" : "bus.restore", "Bus", id);
  done("/admin/buses", bus.active ? `${bus.regNo} taken out of service` : `${bus.regNo} back in service`);
}

// ---------- Staff (admin only) ----------

const ROLES: UserRole[] = ["CUSTOMER", "CONDUCTOR", "OPERATOR", "ADMIN"];
// Agents are added under Agents, which also links them to a wallet.

export async function setRoleAction(form: FormData) {
  const user = await requireAdmin();
  const phone = normalisePhone(str(form, "phone"));
  const role = str(form, "role") as UserRole;
  const back = "/admin/staff";
  if (!phone) done(back, "Enter a 10-digit mobile number", "error");
  if (!ROLES.includes(role)) done(back, "Pick a role", "error");
  if (phone === user.phone && role !== "ADMIN") done(back, "You can't remove your own admin role", "error");
  // Operator staff added here work for EVGO itself; partner operators are added under Operators.
  const operatorId = role === "OPERATOR" ? HOUSE_OPERATOR_ID : null;
  const target = await db.user.upsert({
    where: { phone: phone! },
    update: { role, operatorId },
    create: { phone: phone!, role, operatorId, name: str(form, "name") || null },
  });
  if (str(form, "name")) await db.user.update({ where: { id: target.id }, data: { name: str(form, "name") } });
  await audit(user.id, "staff.setRole", "User", target.id, { phone, role });
  done(back, `${phone} is now ${role.toLowerCase()}`);
}

// ---------- Agents and API partners (admin only) ----------

export async function createAgentAction(form: FormData) {
  const user = await requireAdmin();
  const name = str(form, "name");
  const phone = normalisePhone(str(form, "phone"));
  const bps = Math.round(Number(str(form, "commission") || 5) * 100);
  const back = "/admin/agents";
  if (!name) done(back, "Agent needs a name", "error");
  if (!phone) done(back, "Enter the agent's 10-digit mobile number (they log in with it)", "error");
  if (!(bps >= 0 && bps <= 3000)) done(back, "Commission must be between 0% and 30%", "error");
  const existing = await db.user.findUnique({ where: { phone: phone! } });
  if (existing && existing.role !== "CUSTOMER" && existing.role !== "AGENT") {
    done(back, `${phone} is a staff account; use another number for the agent`, "error");
  }
  const agent = await db.agent.create({
    data: {
      name,
      contactPhone: phone,
      contactEmail: str(form, "email") || null,
      commissionBps: bps,
      creditLimitPaise: rupeesToPaise(form.get("creditLimit")) ?? 0,
    },
  });
  await db.user.upsert({
    where: { phone: phone! },
    update: { role: "AGENT", agentId: agent.id },
    create: { phone: phone!, role: "AGENT", agentId: agent.id, name },
  });
  await audit(user.id, "agent.create", "Agent", agent.id, { name, phone, bps });
  done(
    `/admin/agents/${agent.id}`,
    `${name} added. They can log in with ${phone}. Top up their wallet to start selling.`,
  );
}

export async function updateAgentAction(form: FormData) {
  const user = await requireAdmin();
  const id = str(form, "agentId");
  const back = `/admin/agents/${id}`;
  const bps = Math.round(Number(str(form, "commission")) * 100);
  if (!(bps >= 0 && bps <= 3000)) done(back, "Commission must be between 0% and 30%", "error");
  const credit = rupeesToPaise(form.get("creditLimit"));
  if (credit === null) done(back, "Enter a credit limit (0 for prepaid only)", "error");
  await db.agent.update({
    where: { id },
    data: { commissionBps: bps, creditLimitPaise: credit!, active: form.get("active") === "on" },
  });
  await audit(user.id, "agent.update", "Agent", id, { bps, creditPaise: credit, active: form.get("active") === "on" });
  done(back, "Agent saved");
}

export async function walletAction(form: FormData) {
  const user = await requireAdmin();
  const id = str(form, "agentId");
  const back = `/admin/agents/${id}`;
  const kind = str(form, "kind") === "ADJUSTMENT" ? "ADJUSTMENT" : "TOPUP";
  const raw = str(form, "amount");
  const negative = kind === "ADJUSTMENT" && raw.startsWith("-");
  const paise = rupeesToPaise(raw.replace(/^-/, ""));
  const note = str(form, "note");
  if (!paise) done(back, "Enter an amount in rupees", "error");
  if (!note) done(back, "Add a note, e.g. the bank transfer reference", "error");
  const balance = await adjustWallet(id, negative ? -paise! : paise!, kind, note, user.id);
  await audit(user.id, `agent.${kind.toLowerCase()}`, "Agent", id, { paise: negative ? -paise! : paise!, note });
  done(back, `Wallet updated. New balance ₹${(balance / 100).toLocaleString("en-IN")}`);
}

export async function addAgentUserAction(form: FormData) {
  const user = await requireAdmin();
  const id = str(form, "agentId");
  const back = `/admin/agents/${id}`;
  const phone = normalisePhone(str(form, "phone"));
  if (!phone) done(back, "Enter a 10-digit mobile number", "error");
  const existing = await db.user.findUnique({ where: { phone: phone! } });
  if (existing && existing.role !== "CUSTOMER" && existing.role !== "AGENT")
    done(back, "That number is a staff account", "error");
  await db.user.upsert({
    where: { phone: phone! },
    update: { role: "AGENT", agentId: id },
    create: { phone: phone!, role: "AGENT", agentId: id, name: str(form, "name") || null },
  });
  await audit(user.id, "agent.addUser", "Agent", id, { phone });
  done(back, `${phone} can now sell on this account`);
}

export async function revokeKeyAction(form: FormData) {
  const user = await requireAdmin();
  const key = await db.apiKey.update({ where: { id: str(form, "keyId") }, data: { revokedAt: new Date() } });
  await audit(user.id, "apiKey.revoke", "Agent", key.agentId, { prefix: key.prefix });
  done(`/admin/agents/${key.agentId}`, `Key ${key.prefix}… revoked`);
}

// ---------- Passes ----------

export async function reviewPassAction(form: FormData) {
  const user = await requireStaff();
  const id = str(form, "passId");
  const approve = str(form, "decision") === "approve";
  try {
    await reviewPass(id, user.id, approve, str(form, "note"));
  } catch (e) {
    if (e instanceof PassError) done("/admin/passes", e.message, "error");
    throw e;
  }
  await audit(user.id, approve ? "pass.approve" : "pass.reject", "UserPass", id, { note: str(form, "note") });
  done("/admin/passes", approve ? "Pass approved and active" : "Pass rejected and refunded");
}

export async function createPassProductAction(form: FormData) {
  const user = await requireAdmin();
  const kind = str(form, "kind") as "COMMUTER" | "STUDENT" | "SENIOR";
  const back = "/admin/passes";
  if (!["COMMUTER", "STUDENT", "SENIOR"].includes(kind)) done(back, "Pick a pass type", "error");
  const price = rupeesToPaise(form.get("price"));
  const validDays = Number(str(form, "validDays"));
  const rides = Number(str(form, "rides")) || null;
  const pct = Number(str(form, "discount")) || null;
  if (price === null || !(validDays > 0)) done(back, "Enter a price and how many days it lasts", "error");
  if (kind === "COMMUTER" && !rides) done(back, "A commuter pass needs a number of rides", "error");
  if (kind !== "COMMUTER" && !(pct && pct > 0 && pct <= 100)) done(back, "Enter the discount %", "error");
  const name = str(form, "name");
  if (!name) done(back, "Give the pass a name", "error");
  const p = await db.passProduct.create({
    data: {
      code: `${kind}-${Date.now().toString(36)}`.toUpperCase(),
      name,
      kind,
      description: str(form, "description") || name,
      pricePaise: price!,
      validDays,
      rides: kind === "COMMUTER" ? rides : null,
      discountBps: kind === "COMMUTER" ? null : Math.round(pct! * 100),
      routeId: str(form, "routeId") || null,
      needsVerification: kind !== "COMMUTER",
      minAge: Number(str(form, "minAge")) || null,
      maxAge: Number(str(form, "maxAge")) || null,
    },
  });
  await audit(user.id, "passProduct.create", "PassProduct", p.id, { name, kind });
  done(back, `${name} is on sale`);
}

export async function togglePassProductAction(form: FormData) {
  const user = await requireAdmin();
  const id = str(form, "productId");
  const p = await db.passProduct.findUniqueOrThrow({ where: { id } });
  await db.passProduct.update({ where: { id }, data: { active: !p.active } });
  await audit(user.id, p.active ? "passProduct.pause" : "passProduct.resume", "PassProduct", id);
  done("/admin/passes", p.active ? `${p.name} taken off sale (existing passes still work)` : `${p.name} on sale again`);
}

// ---------- Bus operators (admin only) ----------

/** EVGO onboards an operator directly. Their first login number becomes the operator's owner account. */
export async function onboardOperatorAction(form: FormData) {
  const user = await requireAdmin();
  const back = "/admin/operators";
  const name = str(form, "name");
  const phone = normalisePhone(str(form, "phone"));
  if (!name) done(back, "Operator needs a name", "error");
  if (!phone) done(back, "Enter the owner's 10-digit mobile number (they log in with it)", "error");
  const existing = await db.user.findUnique({ where: { phone: phone! } });
  if (existing && (existing.role !== "CUSTOMER" || existing.operatorId))
    done(back, `${phone} already has a staff, agent or operator account`, "error");
  const approve = form.get("approve") === "on";
  const op = await db.operator.create({
    data: {
      name,
      legalName: str(form, "legalName") || null,
      contactName: str(form, "contactName") || null,
      contactPhone: phone,
      contactEmail: str(form, "email") || null,
      gstin: str(form, "gstin").toUpperCase() || null,
      city: str(form, "city") || null,
      status: approve ? "ACTIVE" : "PENDING",
      approvedAt: approve ? new Date() : null,
    },
  });
  await db.user.upsert({
    where: { phone: phone! },
    update: { role: "OPERATOR", operatorId: op.id },
    create: { phone: phone!, role: "OPERATOR", operatorId: op.id, name: str(form, "contactName") || null },
  });
  await audit(user.id, "operator.onboard", "Operator", op.id, { name, phone, approve });
  done(back, `${name} added. They log in with ${phone} at /operator.${approve ? "" : " Approve them when ready."}`);
}

export async function reviewOperatorAction(form: FormData) {
  const user = await requireAdmin();
  const back = "/admin/operators";
  const id = str(form, "operatorId");
  const decision = str(form, "decision");
  const note = str(form, "note").slice(0, 300) || null;
  if (id === HOUSE_OPERATOR_ID && decision !== "approve") done(back, "EVGO's own fleet can't be paused here", "error");
  const status = decision === "approve" ? "ACTIVE" : decision === "suspend" ? "SUSPENDED" : null;
  if (!status) done(back, "Pick approve or pause", "error");
  const op = await db.operator.update({
    where: { id },
    data: { status: status!, reviewNote: note, ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}) },
  });
  await audit(user.id, `operator.${decision}`, "Operator", id, { note });
  done(
    back,
    status === "ACTIVE"
      ? `${op.name} is live: their buses now show in search`
      : `${op.name} paused: their buses are hidden from search. Existing tickets stay valid.`,
  );
}

/** Open an operator's dashboard as EVGO admin, to check their setup or help them. */
export async function viewAsOperatorAction(form: FormData) {
  await requireAdmin();
  const id = str(form, "operatorId");
  const op = await db.operator.findUnique({ where: { id } });
  if (!op) done("/admin/operators", "Operator not found", "error");
  (await cookies()).set(VIEW_AS_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 3600 });
  redirect("/operator");
}
