import type { Metadata } from "next";
import { onboardOperatorAction, reviewOperatorAction, viewAsOperatorAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, btn, btnGhost, input, label } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { HOUSE_OPERATOR_ID, OPERATOR_STATUS_TEXT } from "@/lib/operators";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Operator Database" };

const TONE = { ACTIVE: "green", PENDING: "amber", SUSPENDED: "red" } as const;

export default async function OperatorsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  await requireAdmin("/admin/operators");
  const sp = await searchParams;
  const operators = await db.operator.findMany({
    include: {
      _count: { select: { buses: true, routes: true, users: true } },
      routes: { select: { _count: { select: { schedules: true } } } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
  });
  const pending = operators.filter((o) => o.status === "PENDING");

  return (
    <>
      <PageTitle
        title="Operator Database"
        sub="Companies selling seats on EVGO. Each manages only its own buses, routes, fares and schedules."
      />
      <Flash ok={sp.ok} error={sp.error} />
      {pending.length > 0 && (
        <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
          {pending.length} operator{pending.length === 1 ? "" : "s"} waiting for approval.
        </p>
      )}

      <div className="grid gap-3">
        {operators.map((o) => {
          const departures = o.routes.reduce((n, r) => n + r._count.schedules, 0);
          return (
            <Card key={o.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-extrabold text-brand-950">
                    {o.name}{" "}
                    {o.id === HOUSE_OPERATOR_ID && (
                      <span className="text-xs font-semibold text-slate-500">(EVGO&apos;s own fleet)</span>
                    )}
                  </p>
                  <p className="text-sm text-slate-600">
                    {[o.legalName, o.city, o.gstin && `GSTIN ${o.gstin}`].filter(Boolean).join(" · ") || "—"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[o.contactName, o.contactPhone, o.contactEmail].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-600">
                    {o._count.buses} buses · {o._count.routes} routes · {departures} departures · {o._count.users}{" "}
                    logins
                    {o.fleetSize ? ` · says ${o.fleetSize} buses` : ""}
                  </p>
                  {o.reviewNote && <p className="mt-1 text-xs text-slate-500">Note: {o.reviewNote}</p>}
                </div>
                <Pill tone={TONE[o.status]}>{OPERATOR_STATUS_TEXT[o.status]}</Pill>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <form action={viewAsOperatorAction}>
                  <input type="hidden" name="operatorId" value={o.id} />
                  <button className={btnGhost}>Open their dashboard</button>
                </form>
                {o.id !== HOUSE_OPERATOR_ID && (
                  <form action={reviewOperatorAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="operatorId" value={o.id} />
                    <input name="note" placeholder="Note (optional)" className={`${input} w-48`} />
                    {o.status !== "ACTIVE" && (
                      <button name="decision" value="approve" className={btn}>
                        Approve · put on sale
                      </button>
                    )}
                    {o.status !== "SUSPENDED" && (
                      <button
                        name="decision"
                        value="suspend"
                        className="min-h-10 rounded-xl px-3 text-sm font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50"
                      >
                        Pause sales
                      </button>
                    )}
                  </form>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Card title="Create an operator account" className="mt-5">
        <p className="-mt-1 mb-3 text-sm text-slate-600">
          Only EVGO admins create operator accounts. The operator logs in on the main website with this mobile number
          and lands on their Operator Dashboard.
        </p>
        <form action={onboardOperatorAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className={label}>
            Brand name
            <input name="name" required className={input} />
          </label>
          <label className={label}>
            Registered company name
            <input name="legalName" className={input} />
          </label>
          <label className={label}>
            Contact person
            <input name="contactName" className={input} />
          </label>
          <label className={label}>
            Owner&apos;s mobile (login)
            <input name="phone" required inputMode="tel" className={input} />
          </label>
          <label className={label}>
            Email
            <input name="email" type="email" className={input} />
          </label>
          <label className={label}>
            GSTIN
            <input name="gstin" className={`${input} uppercase`} />
          </label>
          <label className={label}>
            City
            <input name="city" className={input} />
          </label>
          <label className="flex items-center gap-2 self-end text-sm font-semibold text-slate-700">
            <input type="checkbox" name="approve" className="size-5" /> Approve now
          </label>
          <button className={`${btn} w-fit self-end`}>Create operator</button>
        </form>
      </Card>
    </>
  );
}
