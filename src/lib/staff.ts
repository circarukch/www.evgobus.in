import { notFound, redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import type { UserRole } from "@/generated/prisma/enums";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { istInstant } from "@/lib/time";
import { isHouseStaff } from "@/lib/operators";

export const STAFF_ROLES: UserRole[] = ["ADMIN", "OPERATOR"];
export const isStaff = (role: UserRole) => STAFF_ROLES.includes(role);

/**
 * Gate a page or action to staff. Admins can do everything; operators run
 * day-to-day sales (trips, bookings, schedules, buses, reports) but can't
 * change routes, fares or staff.
 */
export async function requireStaff(roles: UserRole[] = STAFF_ROLES, next = "/admin") {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!roles.includes(user.role)) notFound();
  // Staff of partner bus operators use their own dashboard, not EVGO's admin.
  if (user.role === "OPERATOR" && !isHouseStaff(user)) redirect("/operator");
  return user;
}

export const requireAdmin = (next?: string) => requireStaff(["ADMIN"], next);

export async function audit(
  userId: string,
  action: string,
  entity: string,
  entityId?: string | null,
  detail?: Prisma.InputJsonValue,
) {
  await db.auditLog.create({ data: { userId, action, entity, entityId: entityId ?? null, detail } });
}

/** When a booking's passengers board, from the route timetable. */
export function boardingTime(
  serviceDate: Date,
  departMinutes: number,
  stops: { sequence: number; offsetMinutes: number }[],
  seq: number,
) {
  const offset = stops.find((s) => s.sequence === seq)?.offsetMinutes ?? 0;
  return istInstant(serviceDate.toISOString().slice(0, 10), departMinutes + offset);
}

/** Rupees typed into a form, to paise. Returns null for blanks or junk. */
export function rupeesToPaise(v: FormDataEntryValue | null) {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) && n >= 0 && String(v ?? "").trim() !== "" ? Math.round(n * 100) : null;
}
