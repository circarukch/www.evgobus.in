"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { normalisePhone } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit, requireAdmin, rupeesToPaise } from "@/lib/staff";
import { adjustWallet } from "@/lib/wallet";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function done(msg: string, kind: "ok" | "error" = "ok", extra = ""): never {
  revalidatePath("/admin", "layout");
  redirect(`/admin/users?${kind}=${encodeURIComponent(msg)}${extra}`);
}

export type AssignableRole = "CUSTOMER" | "OPERATOR" | "AGENT";
const ROLES: AssignableRole[] = ["CUSTOMER", "OPERATOR", "AGENT"];

/**
 * Work out the operator company or agent account a user should be linked to,
 * creating a new one if the admin asked for that. Returns the link fields.
 */
async function linkFor(role: AssignableRole, form: FormData, staffId: string, contactName: string, phone: string) {
  if (role === "CUSTOMER") return { operatorId: null, agentId: null };

  if (role === "OPERATOR") {
    const pick = str(form, "operatorId");
    if (pick && pick !== "new") {
      const op = await db.operator.findUnique({ where: { id: pick } });
      if (!op) done("Pick an operator company", "error");
      return { operatorId: op!.id, agentId: null };
    }
    const name = str(form, "operatorName");
    if (!name) done("Enter the operator company name, or pick an existing company", "error");
    const approve = form.get("operatorApprove") === "on";
    const op = await db.operator.create({
      data: {
        name,
        contactName: contactName || null,
        contactPhone: phone,
        contactEmail: str(form, "email") || null,
        gstin: str(form, "gstin").toUpperCase() || null,
        city: str(form, "city") || null,
        status: approve ? "ACTIVE" : "PENDING",
        approvedAt: approve ? new Date() : null,
      },
    });
    await audit(staffId, "operator.onboard", "Operator", op.id, { name, phone, approve });
    return { operatorId: op.id, agentId: null };
  }

  const pick = str(form, "agentId");
  if (pick && pick !== "new") {
    const ag = await db.agent.findUnique({ where: { id: pick } });
    if (!ag) done("Pick an agent account", "error");
    return { operatorId: null, agentId: ag!.id };
  }
  const name = str(form, "agentName") || contactName;
  if (!name) done("Enter the agency name, or pick an existing agent account", "error");
  const bps = Math.round(Number(str(form, "commission") || 5) * 100);
  if (!(bps >= 0 && bps <= 3000)) done("Commission must be between 0% and 30%", "error");
  const opening = rupeesToPaise(form.get("openingWallet")) ?? 0;
  const agent = await db.agent.create({
    data: {
      name,
      contactPhone: phone,
      contactEmail: str(form, "email") || null,
      commissionBps: bps,
      creditLimitPaise: rupeesToPaise(form.get("creditLimit")) ?? 0,
    },
  });
  if (opening > 0)
    await adjustWallet(agent.id, opening, "TOPUP", str(form, "walletNote") || "Opening balance", staffId);
  await audit(staffId, "agent.create", "Agent", agent.id, { name, phone, bps, openingPaise: opening });
  return { operatorId: null, agentId: agent.id };
}

const ROLE_NAME: Record<AssignableRole, string> = { CUSTOMER: "Customer", OPERATOR: "Operator", AGENT: "Agent" };

export async function createUserAction(form: FormData) {
  const admin = await requireAdmin("/admin/users");
  const phone = normalisePhone(str(form, "phone"));
  const name = str(form, "name").slice(0, 80);
  const email = str(form, "email").slice(0, 120);
  const role = str(form, "role") as AssignableRole;
  if (!name) done("Enter the person's name", "error");
  if (!phone) done("Enter a valid 10-digit mobile number", "error");
  if (!ROLES.includes(role)) done("Assign a role", "error");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) done("Check the email address", "error");
  const existing = await db.user.findUnique({ where: { phone: phone! } });
  if (existing)
    done(
      `${phone} already has an account (${existing.role.toLowerCase()}). Use Change role in the list below.`,
      "error",
      `&q=${phone}`,
    );
  const link = await linkFor(role, form, admin.id, name, phone!);
  const user = await db.user.create({ data: { phone: phone!, name, email: email || null, role, ...link } });
  await audit(admin.id, "user.create", "User", user.id, { phone, role });
  done(`${name} created as ${ROLE_NAME[role]}. They log in on the website with ${phone}.`, "ok", `&q=${phone}`);
}

export async function changeRoleAction(form: FormData) {
  const admin = await requireAdmin("/admin/users");
  const user = await db.user.findUnique({ where: { id: str(form, "userId") } });
  const role = str(form, "role") as AssignableRole;
  if (!user) done("User not found", "error");
  if (!ROLES.includes(role)) done("Assign a role", "error");
  if (
    user!.role === "ADMIN" ||
    user!.role === "CONDUCTOR" ||
    (user!.role === "OPERATOR" && user!.operatorId === "evgo")
  )
    done("EVGO staff roles are managed under Staff", "error");
  const link = await linkFor(role, form, admin.id, user!.name ?? "", user!.phone);
  await db.user.update({ where: { id: user!.id }, data: { role, ...link } });
  if (role !== user!.role || link.operatorId !== user!.operatorId || link.agentId !== user!.agentId) {
    // Log them out so their new dashboard applies straight away.
    await db.session.deleteMany({ where: { userId: user!.id } });
  }
  await audit(admin.id, "user.changeRole", "User", user!.id, { from: user!.role, to: role, ...link });
  done(`${user!.name ?? user!.phone} is now ${ROLE_NAME[role]}`, "ok", `&q=${user!.phone}`);
}
