"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { currentUser, normalisePhone } from "@/lib/auth";
import { ensureTrip } from "@/lib/booking";
import { db } from "@/lib/db";
import { validateLayout } from "@/lib/layouts";
import { VIEW_AS_COOKIE, ownBus, ownRoute, ownSchedule, requireOperator, usableLayoutsWhere } from "@/lib/operators";
import { RouteEditError, insertStop, recalcFares, removeStop, uniqueStopSlug, formulaFare } from "@/lib/route-edit";
import { audit, rupeesToPaise } from "@/lib/staff";
import { isValidDateString, istInstant, parseTime } from "@/lib/time";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => {
  const n = Number(str(f, k));
  return Number.isInteger(n) && n >= 0 && str(f, k) !== "" ? n : null;
};

/** Back to the page with a one-line result for the flash banner. */
function done(path: string, msg: string, kind: "ok" | "error" = "ok"): never {
  revalidatePath("/operator", "layout");
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${kind}=${encodeURIComponent(msg)}`);
}

// ---------- Applying and company profile ----------

/** A customer applies to sell their buses on EVGO. They can set up straight away; sales start once approved. */
export async function applyAction(form: FormData) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/operator/apply");
  if (user.operatorId) redirect("/operator");
  const back = "/operator/apply";
  if (user.role !== "CUSTOMER")
    done(back, "This account is already a staff or agent account. Use another mobile number.", "error");
  const name = str(form, "name");
  if (name.length < 2) done(back, "Enter your company or brand name", "error");
  if (!str(form, "contactName")) done(back, "Enter a contact person", "error");
  const op = await db.operator.create({
    data: {
      name,
      legalName: str(form, "legalName") || null,
      contactName: str(form, "contactName"),
      contactPhone: user.phone,
      contactEmail: str(form, "email") || null,
      gstin: str(form, "gstin").toUpperCase() || null,
      city: str(form, "city") || null,
      fleetSize: int(form, "fleetSize"),
    },
  });
  await db.user.update({
    where: { id: user.id },
    data: { role: "OPERATOR", operatorId: op.id, name: user.name ?? str(form, "contactName") },
  });
  await audit(user.id, "operator.apply", "Operator", op.id, { name });
  done("/operator", "Thanks! Set up your buses and routes now. EVGO will review and switch on sales.");
}

export async function updateProfileAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const name = str(form, "name");
  if (name.length < 2) done("/operator/profile", "Company name is required", "error");
  await db.operator.update({
    where: { id: operatorId },
    data: {
      name,
      legalName: str(form, "legalName") || null,
      contactName: str(form, "contactName") || null,
      contactEmail: str(form, "email") || null,
      gstin: str(form, "gstin").toUpperCase() || null,
      city: str(form, "city") || null,
    },
  });
  await audit(user.id, "operator.updateProfile", "Operator", operatorId);
  done("/operator/profile", "Company details saved");
}

export async function addTeamMemberAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const back = "/operator/profile";
  const phone = normalisePhone(str(form, "phone"));
  if (!phone) done(back, "Enter a 10-digit mobile number", "error");
  const existing = await db.user.findUnique({ where: { phone: phone! } });
  if (existing && (existing.role !== "CUSTOMER" || existing.operatorId))
    done(back, "That number already has a staff, agent or operator account", "error");
  await db.user.upsert({
    where: { phone: phone! },
    update: { role: "OPERATOR", operatorId },
    create: { phone: phone!, role: "OPERATOR", operatorId, name: str(form, "name") || null },
  });
  await audit(user.id, "operator.addUser", "Operator", operatorId, { phone });
  done(back, `${phone} can now log in and manage your buses`);
}

export async function removeTeamMemberAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const id = str(form, "userId");
  if (id === user.id) done("/operator/profile", "You can't remove yourself", "error");
  await db.user.updateMany({
    where: { id, operatorId, role: "OPERATOR" },
    data: { role: "CUSTOMER", operatorId: null },
  });
  await audit(user.id, "operator.removeUser", "Operator", operatorId, { userId: id });
  done("/operator/profile", "Removed from your team");
}

/** EVGO admins: stop looking at a partner operator's dashboard. */
export async function stopViewingAction() {
  (await cookies()).delete(VIEW_AS_COOKIE);
  redirect("/admin/operators");
}

// ---------- Seat layouts and buses ----------

export async function createLayoutAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const back = "/operator/buses/layouts/new";
  const name = str(form, "name");
  if (!name) done(back, "Give the layout a name, e.g. 2+2 seater 40", "error");
  let raw: unknown;
  try {
    raw = JSON.parse(str(form, "map"));
  } catch {
    done(back, "Layout could not be read. Try again.", "error");
  }
  const v = validateLayout(raw);
  if ("error" in v) done(back, v.error, "error");
  const layout = await db.seatLayout.create({
    data: { name: name.slice(0, 60), map: v.map as unknown as Prisma.InputJsonValue, seatCount: v.seats, operatorId },
  });
  await audit(user.id, "layout.create", "SeatLayout", layout.id, { name, seats: v.seats });
  done("/operator/buses", `Layout "${name}" saved with ${v.seats} seats. Add a bus with it below.`);
}

export async function deleteLayoutAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const id = str(form, "layoutId");
  const layout = await db.seatLayout.findFirst({
    where: { id, operatorId },
    include: { _count: { select: { buses: true, schedules: true } } },
  });
  if (!layout) done("/operator/buses", "Layout not found", "error");
  if (layout!._count.buses || layout!._count.schedules)
    done("/operator/buses", "This layout is used by a bus or a departure, so it can't be deleted", "error");
  await db.seatLayout.delete({ where: { id } });
  await audit(user.id, "layout.delete", "SeatLayout", id);
  done("/operator/buses", "Layout deleted");
}

export async function createBusAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const back = "/operator/buses";
  const regNo = str(form, "regNo")
    .toUpperCase()
    .replace(/[\s-]+/g, "");
  if (!/^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(regNo))
    done(back, "Registration should look like AP39EV0005", "error");
  const layout = await db.seatLayout.findFirst({
    where: { id: str(form, "layoutId"), ...usableLayoutsWhere(operatorId) },
  });
  if (!layout) done(back, "Pick a seat layout (or draw one first)", "error");
  const amenities = form.getAll("amenities").map(String).filter(Boolean).slice(0, 12);
  try {
    const bus = await db.bus.create({
      data: {
        regNo,
        name: str(form, "name") || regNo,
        layoutId: layout!.id,
        amenities,
        batteryKwh: int(form, "batteryKwh"),
        rangeKm: int(form, "rangeKm"),
        operatorId,
      },
    });
    await audit(user.id, "bus.create", "Bus", bus.id, { regNo });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      done(back, `${regNo} is already registered on EVGO`, "error");
    throw e;
  }
  done(back, `${regNo} added to your fleet`);
}

export async function toggleBusAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const bus = await ownBus(operatorId, str(form, "busId"));
  await db.bus.update({ where: { id: bus.id }, data: { active: !bus.active } });
  await audit(user.id, bus.active ? "bus.retire" : "bus.restore", "Bus", bus.id);
  done("/operator/buses", bus.active ? `${bus.regNo} taken out of service` : `${bus.regNo} back in service`);
}

// ---------- Routes, pickup and drop points, fares ----------

/** Find a shared stop, or create a new point for this operator's route. */
async function pointFrom(form: FormData, prefix: string) {
  const existing = str(form, `${prefix}StopId`);
  if (existing && existing !== "new") {
    const s = await db.stop.findUnique({ where: { id: existing } });
    return s?.id ?? null;
  }
  const name = str(form, `${prefix}Name`);
  const city = str(form, `${prefix}City`);
  if (!name || !city) return null;
  const s = await db.stop.create({
    data: {
      slug: await uniqueStopSlug(city, name),
      name: name.slice(0, 60),
      city: city.slice(0, 40),
      landmark: str(form, `${prefix}Landmark`) || null,
      address: str(form, `${prefix}Address`) || null,
    },
  });
  return s.id;
}

export async function createRouteAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const back = "/operator/routes";
  const code = str(form, "code").toUpperCase().replace(/\s+/g, "-");
  const minutes = int(form, "minutes");
  const km = int(form, "km");
  const perKm = Number(str(form, "perKm") || 2);
  const minRupees = Number(str(form, "min") || 100);
  if (!/^[A-Z0-9-]{3,20}$/.test(code))
    done(back, "Route code: 3 to 20 letters, digits or dashes, like VJA-VSKP", "error");
  if (!minutes || !km) done(back, "Enter the total journey time (minutes) and distance (km)", "error");
  if (!(perKm > 0) || !(minRupees >= 0)) done(back, "Enter a rate per km and a minimum fare", "error");
  const fromId = await pointFrom(form, "from");
  const toId = await pointFrom(form, "to");
  if (!fromId || !toId) done(back, "Pick the first and last stop, or type a new point's name and city", "error");
  if (fromId === toId) done(back, "The first and last stop must be different", "error");
  const [from, to] = await Promise.all([
    db.stop.findUniqueOrThrow({ where: { id: fromId! } }),
    db.stop.findUniqueOrThrow({ where: { id: toId! } }),
  ]);
  try {
    const route = await db.route.create({
      data: {
        code,
        name: `${from.city} → ${to.city}`,
        originCity: from.city,
        destCity: to.city,
        distanceKm: km!,
        operatorId,
        stops: {
          create: [
            { stopId: from.id, sequence: 1, offsetMinutes: 0, distanceKm: 0, canBoard: true, canDrop: false },
            { stopId: to.id, sequence: 2, offsetMinutes: minutes!, distanceKm: km!, canBoard: false, canDrop: true },
          ],
        },
        fares: { create: [{ fromStopId: from.id, toStopId: to.id, amountPaise: formulaFare(km!, perKm, minRupees) }] },
      },
    });
    await audit(user.id, "route.create", "Route", route.id, { code });
    done(`/operator/routes/${route.id}`, "Route created. Now add pickup and drop points in between, then check fares.");
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      done(back, `Route code ${code} is taken. Try another, e.g. with your initials.`, "error");
    throw e;
  }
}

export async function addPointAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const route = await ownRoute(operatorId, str(form, "routeId"));
  const back = `/operator/routes/${route.id}`;
  const after = int(form, "after");
  const offset = int(form, "offset");
  const km = int(form, "km");
  if (after === null || offset === null || km === null) done(back, "Enter minutes and km from the start", "error");
  const stopId = await pointFrom(form, "p");
  if (!stopId) done(back, "Pick a point, or type a new point's name and city", "error");
  try {
    const fares = await insertStop(route.id, {
      stopId: stopId!,
      after: after!,
      offsetMinutes: offset!,
      distanceKm: km!,
      haltMinutes: int(form, "halt") ?? 0,
      canBoard: form.get("board") === "on",
      canDrop: form.get("drop") === "on",
    });
    await audit(user.id, "route.addPoint", "Route", route.id, { stopId });
    done(
      back,
      `Point added.${fares ? ` ${fares} new fares were filled in from your current rate; check them below.` : ""}`,
    );
  } catch (e) {
    if (e instanceof RouteEditError) done(back, e.message, "error");
    throw e;
  }
}

export async function removePointAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const route = await ownRoute(operatorId, str(form, "routeId"));
  const back = `/operator/routes/${route.id}`;
  try {
    const rs = await db.routeStop.findFirst({ where: { id: str(form, "routeStopId"), routeId: route.id } });
    if (rs?.sequence === 1) done(back, "The first stop sets the departure time, so it can't be removed", "error");
    await removeStop(route.id, str(form, "routeStopId"));
  } catch (e) {
    if (e instanceof RouteEditError) done(back, e.message, "error");
    throw e;
  }
  await audit(user.id, "route.removePoint", "Route", route.id);
  done(back, "Point removed");
}

export async function updateTimingsAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const route = await ownRoute(operatorId, str(form, "routeId"));
  const back = `/operator/routes/${route.id}`;
  const stops = await db.routeStop.findMany({ where: { routeId: route.id }, orderBy: { sequence: "asc" } });
  const ops = [];
  let last = -1;
  let lastKm = -1;
  for (const rs of stops) {
    const offset = rs.sequence === 1 ? 0 : int(form, `offset_${rs.id}`);
    const halt = int(form, `halt_${rs.id}`) ?? 0;
    const km = rs.sequence === 1 ? 0 : int(form, `km_${rs.id}`);
    if (offset === null || km === null) done(back, "Times and distances must be whole numbers", "error");
    if (offset! < last) done(back, "Each point must be reached after the one before it", "error");
    if (km! < lastKm) done(back, "Km from start must go up along the route", "error");
    last = offset! + halt;
    lastKm = km!;
    ops.push(
      db.routeStop.update({
        where: { id: rs.id },
        data: {
          offsetMinutes: offset!,
          haltMinutes: halt,
          distanceKm: km!,
          canBoard: form.get(`board_${rs.id}`) === "on",
          canDrop: form.get(`drop_${rs.id}`) === "on",
        },
      }),
    );
  }
  ops.push(db.route.update({ where: { id: route.id }, data: { distanceKm: lastKm } }));
  await db.$transaction(ops);
  await audit(user.id, "route.updateStops", "Route", route.id);
  done(back, "Pickup and drop times saved. They apply to every departure on this route.");
}

export async function updateFaresAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const route = await ownRoute(operatorId, str(form, "routeId"));
  const back = `/operator/routes/${route.id}`;
  const stopIds = new Set((await db.routeStop.findMany({ where: { routeId: route.id } })).map((s) => s.stopId));
  const ops = [];
  for (const [key, value] of form.entries()) {
    const m = key.match(/^fare_(\w+)_(\w+)$/);
    if (!m || !stopIds.has(m[1]) || !stopIds.has(m[2])) continue;
    const amountPaise = rupeesToPaise(value);
    const id = { routeId: route.id, fromStopId: m[1], toStopId: m[2], seatClass: "STANDARD" };
    ops.push(
      amountPaise === null
        ? db.fare.deleteMany({ where: id })
        : db.fare.upsert({
            where: { routeId_fromStopId_toStopId_seatClass: id },
            update: { amountPaise },
            create: { ...id, amountPaise },
          }),
    );
  }
  await db.$transaction(ops);
  await audit(user.id, "route.updateFares", "Route", route.id);
  done(back, "Fares saved. New bookings pay these; existing tickets keep their price.");
}

export async function fareFormulaAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const route = await ownRoute(operatorId, str(form, "routeId"));
  const back = `/operator/routes/${route.id}`;
  const perKm = Number(str(form, "perKm"));
  const min = Number(str(form, "min"));
  if (!(perKm > 0) || !(min >= 0)) done(back, "Enter a rate per km and a minimum fare", "error");
  await recalcFares(route.id, perKm, min);
  await audit(user.id, "route.fareFormula", "Route", route.id, { perKm, min });
  done(back, `All fares recalculated at ₹${perKm}/km, minimum ₹${min}`);
}

export async function toggleRouteAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const route = await ownRoute(operatorId, str(form, "routeId"));
  await db.route.update({ where: { id: route.id }, data: { active: !route.active } });
  await audit(user.id, route.active ? "route.pause" : "route.resume", "Route", route.id);
  done(
    `/operator/routes/${route.id}`,
    route.active ? "Route paused: it no longer shows in search" : "Route switched on",
  );
}

// ---------- Schedules and daily departures ----------

export async function createScheduleAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const back = "/operator/schedules";
  const route = await ownRoute(operatorId, str(form, "routeId"));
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
  const layout = await db.seatLayout.findFirst({
    where: { id: str(form, "layoutId"), ...usableLayoutsWhere(operatorId) },
  });
  if (!layout) done(back, "Pick a seat layout", "error");
  const s = await db.schedule.create({
    data: {
      routeId: route.id,
      layoutId: layout!.id,
      departMinutes: departMinutes!,
      daysOfWeek: days,
      validFrom: new Date(`${validFrom}T00:00:00Z`),
      validTo: validTo ? new Date(`${validTo}T00:00:00Z`) : null,
      label: `${route.originCity} ${str(form, "time")}`,
    },
  });
  await audit(user.id, "schedule.create", "Schedule", s.id, { routeId: route.id, days });
  done(back, "Departure added");
}

export async function updateScheduleAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const back = "/operator/schedules";
  const s = await ownSchedule(operatorId, str(form, "scheduleId"));
  if (form.get("toggle") !== null) {
    await db.schedule.update({ where: { id: s.id }, data: { active: !s.active } });
    await audit(user.id, s.active ? "schedule.pause" : "schedule.resume", "Schedule", s.id);
    done(back, s.active ? "Departure paused. Existing bookings stay valid." : "Departure back on sale");
  }
  const days = form
    .getAll("days")
    .map(Number)
    .filter((d) => d >= 1 && d <= 7);
  const validTo = str(form, "validTo");
  if (days.length === 0) done(back, "Pick at least one day", "error");
  if (validTo && !isValidDateString(validTo)) done(back, "Check the end date", "error");
  await db.schedule.update({
    where: { id: s.id },
    data: { daysOfWeek: days, validTo: validTo ? new Date(`${validTo}T00:00:00Z`) : null },
  });
  await audit(user.id, "schedule.update", "Schedule", s.id, { days, validTo });
  done(back, "Departure updated");
}

export async function assignBusAction(form: FormData) {
  const { user, operatorId } = await requireOperator();
  const date = str(form, "date");
  const back = `/operator/departures?date=${date}`;
  const s = await ownSchedule(operatorId, str(form, "scheduleId"));
  if (!isValidDateString(date)) done(back, "Unknown date", "error");
  const busId = str(form, "busId") || null;
  if (busId) {
    const bus = await ownBus(operatorId, busId);
    if (bus.layoutId !== s.layoutId) done(back, "That bus has a different seat layout from this departure", "error");
  }
  const tripId = await ensureTrip(s.id, new Date(`${date}T00:00:00Z`), istInstant(date, s.departMinutes));
  await db.trip.update({ where: { id: tripId }, data: { busId } });
  await audit(user.id, "trip.assignBus", "Trip", tripId, { busId, date });
  done(back, busId ? "Bus assigned" : "Bus removed");
}
