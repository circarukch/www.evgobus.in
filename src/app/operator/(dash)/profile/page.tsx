import type { Metadata } from "next";
import { addTeamMemberAction, removeTeamMemberAction, updateProfileAction } from "@/app/operator/actions";
import { Card, Flash, PageTitle, btn, btnGhost, input, label } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { requireOperator } from "@/lib/operators";

export const metadata: Metadata = { title: "Company & team" };

export default async function OperatorProfile({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { operator, user } = await requireOperator("/operator/profile");
  const sp = await searchParams;
  const team = await db.user.findMany({
    where: { operatorId: operator.id, role: "OPERATOR" },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      <PageTitle title="Company & team" />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-5 xl:grid-cols-[1fr_22rem]">
        <Card title="Company details">
          <form action={updateProfileAction} className="grid gap-3 sm:grid-cols-2">
            <label className={label}>
              Brand name (shown to customers)
              <input name="name" required defaultValue={operator.name} className={input} />
            </label>
            <label className={label}>
              Registered company name
              <input name="legalName" defaultValue={operator.legalName ?? ""} className={input} />
            </label>
            <label className={label}>
              Contact person
              <input name="contactName" defaultValue={operator.contactName ?? ""} className={input} />
            </label>
            <label className={label}>
              Email
              <input name="email" type="email" defaultValue={operator.contactEmail ?? ""} className={input} />
            </label>
            <label className={label}>
              GSTIN
              <input name="gstin" defaultValue={operator.gstin ?? ""} className={`${input} uppercase`} />
            </label>
            <label className={label}>
              Home city
              <input name="city" defaultValue={operator.city ?? ""} className={input} />
            </label>
            <button className={`${btn} w-fit`}>Save</button>
          </form>
        </Card>
        <Card title="Team">
          <p className="-mt-1 mb-3 text-sm text-slate-600">
            People who can log in with their mobile number and manage your buses.
          </p>
          <ul className="mb-4 grid gap-2 text-sm">
            {team.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2">
                <span>
                  <b>{m.name ?? "—"}</b> <span className="text-slate-500">{m.phone}</span>
                </span>
                {m.id !== user.id && (
                  <form action={removeTeamMemberAction}>
                    <input type="hidden" name="userId" value={m.id} />
                    <button className="text-xs font-semibold text-red-700 hover:underline">Remove</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <form action={addTeamMemberAction} className="grid gap-2">
            <input name="name" placeholder="Name" className={input} />
            <input name="phone" required inputMode="tel" placeholder="Mobile number" className={input} />
            <button className={btnGhost}>Add to team</button>
          </form>
        </Card>
      </div>
    </>
  );
}
