import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { changeRoleAction, createUserAction } from "@/app/admin/users/actions";
import { RoleFields } from "@/components/admin/RoleFields";
import { Card, Flash, PageTitle, Pill, Table, btn, btnGhost, input, label, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { HOUSE_OPERATOR_ID } from "@/lib/operators";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Users" };

const ROLE_TEXT: Record<string, string> = {
  CUSTOMER: "Customer",
  OPERATOR: "Operator",
  AGENT: "Agent",
  ADMIN: "Admin",
  CONDUCTOR: "Conductor",
};
const TONE = { CUSTOMER: "slate", OPERATOR: "green", AGENT: "amber", ADMIN: "blue", CONDUCTOR: "slate" } as const;
const FILTERS = ["", "CUSTOMER", "OPERATOR", "AGENT"] as const;

type SP = Promise<{ q?: string; role?: string; ok?: string; error?: string }>;

export default async function UsersPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin("/admin/users");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const role = FILTERS.find((r) => r && r === sp.role);
  const digits = q.replace(/\D/g, "");
  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(q
      ? {
          OR: [
            ...(digits.length >= 3 ? [{ phone: { contains: digits.slice(-10) } }] : []),
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [users, operators, agents] = await Promise.all([
    db.user.findMany({
      where,
      include: { operator: { select: { name: true } }, agent: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.operator.findMany({
      where: { id: { not: HOUSE_OPERATOR_ID } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.agent.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const staff = (u: (typeof users)[number]) =>
    u.role === "ADMIN" ||
    u.role === "CONDUCTOR" ||
    (u.role === "OPERATOR" && (!u.operatorId || u.operatorId === HOUSE_OPERATOR_ID));

  return (
    <>
      <PageTitle
        title="Users"
        sub="Create accounts and assign roles. People log in on the website with their mobile number."
      />
      <Flash ok={sp.ok} error={sp.error} />

      <Card title="Create user">
        <form action={createUserAction} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={label}>
              Full name
              <input name="name" required className={input} />
            </label>
            <label className={label}>
              Mobile number (login)
              <input name="phone" required inputMode="tel" placeholder="98765 43210" className={input} />
            </label>
            <label className={label}>
              Email (optional)
              <input name="email" type="email" className={input} />
            </label>
          </div>
          <RoleFields operators={operators} agents={agents} />
          <button className={`${btn} w-fit`}>Create user</button>
        </form>
      </Card>

      <Card title="All users" className="mt-5">
        <form className="mb-3 flex flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="Name, mobile or email" className={`${input} w-56`} />
          <select name="role" defaultValue={role ?? ""} className={`${input} w-40`} aria-label="Role">
            <option value="">All roles</option>
            <option value="CUSTOMER">Customers</option>
            <option value="OPERATOR">Operators</option>
            <option value="AGENT">Agents</option>
          </select>
          <button className={btnGhost}>Search</button>
          {(q || role) && (
            <Link href="/admin/users" className="self-center text-sm font-semibold text-brand-800 hover:underline">
              Clear
            </Link>
          )}
        </form>
        <Table head={["Name", "Mobile", "Role", "Linked to", ""]}>
          {users.map((u) => (
            <tr key={u.id}>
              <td className={td}>
                <b>{u.name ?? "—"}</b>
                {u.email && <p className="text-xs text-slate-500">{u.email}</p>}
              </td>
              <td className={`${td} font-mono`}>{u.phone}</td>
              <td className={td}>
                <Pill tone={TONE[u.role]}>{ROLE_TEXT[u.role]}</Pill>
              </td>
              <td className={td}>{u.operator?.name ?? u.agent?.name ?? "—"}</td>
              <td className={td}>
                {staff(u) ? (
                  <Link href="/admin/staff" className="text-xs font-semibold text-slate-500 hover:underline">
                    EVGO staff
                  </Link>
                ) : (
                  <details>
                    <summary className="cursor-pointer list-none text-sm font-semibold text-brand-800 hover:underline">
                      Change role
                    </summary>
                    <form action={changeRoleAction} className="mt-2 grid w-[min(36rem,80vw)] gap-2">
                      <input type="hidden" name="userId" value={u.id} />
                      <RoleFields
                        operators={operators}
                        agents={agents}
                        initialRole={u.role}
                        initialOperatorId={u.operatorId}
                        initialAgentId={u.agentId}
                      />
                      <button className={`${btn} w-fit`}>Save role</button>
                    </form>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {users.length === 0 && <p className="mt-2 text-sm text-slate-500">No users found.</p>}
      </Card>
    </>
  );
}
