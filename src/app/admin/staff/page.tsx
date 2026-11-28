import type { Metadata } from "next";
import { setRoleAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, Table, btn, input, label, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Staff" };

const ROLE_HELP = [
  ["ADMIN", "Everything, including routes, fares and staff"],
  ["OPERATOR", "Trips, bookings, refunds, schedules, buses, reports"],
  ["CONDUCTOR", "Passenger list and QR ticket scanning at /conductor"],
  ["CUSTOMER", "No staff access (agents are managed under Agents & API)"],
];

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireAdmin("/admin/staff");
  const sp = await searchParams;
  const staff = await db.user.findMany({
    where: { role: { not: "CUSTOMER" } },
    orderBy: [{ role: "asc" }, { phone: "asc" }],
  });

  return (
    <>
      <PageTitle title="Staff" sub="Staff log in with their mobile number and a one-time code, like customers." />
      <Flash ok={sp.ok} error={sp.error} />

      <div className="grid gap-5 xl:grid-cols-[1fr_22rem]">
        <Card>
          <Table head={["Mobile", "Name", "Role", "Since"]}>
            {staff.map((u) => (
              <tr key={u.id}>
                <td className={`${td} tabular-nums`}>{u.phone}</td>
                <td className={td}>{u.name ?? "—"}</td>
                <td className={td}>
                  <Pill tone={u.role === "ADMIN" ? "blue" : u.role === "OPERATOR" ? "green" : "slate"}>
                    {u.role.toLowerCase()}
                  </Pill>
                </td>
                <td className={td}>{u.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Add or change staff">
          <form action={setRoleAction} className="grid gap-3">
            <label className={label}>
              Mobile number
              <input name="phone" required inputMode="tel" placeholder="98765 43210" className={input} />
            </label>
            <label className={label}>
              Name
              <input name="name" placeholder="Optional" className={input} />
            </label>
            <label className={label}>
              Role
              <select name="role" defaultValue="OPERATOR" className={input}>
                {ROLE_HELP.map(([r]) => (
                  <option key={r} value={r}>
                    {r.toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
            <button className={btn}>Save</button>
          </form>
          <dl className="mt-4 grid gap-2 text-xs text-slate-600">
            {ROLE_HELP.map(([r, h]) => (
              <div key={r}>
                <dt className="font-bold text-slate-800">{r.toLowerCase()}</dt>
                <dd>{h}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
