import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** EVGO's own fleet. Everything created before multi-operator belongs to it. */
export const HOUSE_OPERATOR_ID = "evgo";

/** Cookie an EVGO admin sets to look at (and help with) another operator's dashboard. */
export const VIEW_AS_COOKIE = "evgo_view_operator";

/** Where each kind of account lands after logging in on the shared web interface. */
export function homeFor(user: { role: string; operatorId: string | null }) {
  if (user.role === "ADMIN" || isHouseStaff(user)) return "/admin";
  if (user.role === "OPERATOR") return "/operator";
  if (user.role === "AGENT") return "/agent";
  if (user.role === "CONDUCTOR") return "/conductor";
  return "/trips";
}

/** Routes customers can see and buy: switched on, and run by an approved operator. */
export const liveRouteWhere = { active: true, operator: { status: "ACTIVE" } } satisfies Prisma.RouteWhereInput;

/** True for OPERATOR-role users who work for EVGO itself rather than a partner operator. */
export function isHouseStaff(user: { role: string; operatorId: string | null }) {
  return user.role === "OPERATOR" && (user.operatorId === null || user.operatorId === HOUSE_OPERATOR_ID);
}

/**
 * Gate an operator dashboard page or action. Operator staff see only their own
 * company. EVGO admins see EVGO's fleet by default, or whichever operator they
 * picked under Admin → Operators.
 */
export async function requireOperator(next = "/operator") {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  let operatorId: string | null = null;
  let adminView = false;
  if (user.role === "ADMIN") {
    adminView = true;
    operatorId = (await cookies()).get(VIEW_AS_COOKIE)?.value || HOUSE_OPERATOR_ID;
  } else if (user.role === "OPERATOR") {
    operatorId = user.operatorId ?? HOUSE_OPERATOR_ID;
  } else {
    // Operator accounts are created by EVGO admins only.
    notFound();
  }
  if (!operatorId) notFound();
  const operator = await db.operator.findUnique({ where: { id: operatorId } });
  if (!operator) {
    if (adminView) (await cookies()).delete(VIEW_AS_COOKIE);
    notFound();
  }
  return { user, operator, operatorId: operator.id, adminView };
}

/** Throws a 404 unless the route belongs to this operator. */
export async function ownRoute(operatorId: string, routeId: string) {
  const route = await db.route.findFirst({ where: { id: routeId, operatorId } });
  if (!route) notFound();
  return route;
}

export async function ownSchedule(operatorId: string, scheduleId: string) {
  const s = await db.schedule.findFirst({ where: { id: scheduleId, route: { operatorId } } });
  if (!s) notFound();
  return s;
}

export async function ownBus(operatorId: string, busId: string) {
  const bus = await db.bus.findFirst({ where: { id: busId, operatorId } });
  if (!bus) notFound();
  return bus;
}

/** Layouts an operator can put on a bus or schedule: its own, plus EVGO's shared templates. */
export const usableLayoutsWhere = (operatorId: string) =>
  ({ OR: [{ operatorId }, { operatorId: null }] }) satisfies Prisma.SeatLayoutWhereInput;

export const OPERATOR_STATUS_TEXT = {
  PENDING: "Waiting for EVGO approval",
  ACTIVE: "Live",
  SUSPENDED: "Paused by EVGO",
} as const;
