import type { Metadata } from "next";
import { stopViewingAction } from "@/app/operator/actions";
import { AdminNav, type NavItem } from "@/components/admin/AdminNav";
import { Pill } from "@/components/admin/ui";
import { OPERATOR_STATUS_TEXT, requireOperator } from "@/lib/operators";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Operator", template: "%s · EVGO Operator" },
  robots: { index: false },
};

const ITEMS: NavItem[] = [
  { href: "/operator", label: "Dashboard" },
  { href: "/operator/departures", label: "Departures" },
  { href: "/operator/bookings", label: "Bookings" },
  { href: "/operator/routes", label: "Routes & fares" },
  { href: "/operator/schedules", label: "Schedules" },
  { href: "/operator/buses", label: "Buses & seats" },
  { href: "/operator/reports", label: "Reports" },
  { href: "/operator/profile", label: "Company & team" },
];

export default async function OperatorLayout({ children }: { children: React.ReactNode }) {
  const { user, operator, adminView } = await requireOperator();
  const tone = operator.status === "ACTIVE" ? "green" : operator.status === "PENDING" ? "amber" : "red";
  return (
    <>
      <div className="bg-gradient-to-r from-brand-800 via-teal-brand to-leaf-400 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Operator Dashboard</p>
            <p className="truncate text-lg font-extrabold">{operator.name}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/95 px-1 py-0.5">
              <Pill tone={tone}>{OPERATOR_STATUS_TEXT[operator.status]}</Pill>
            </span>
            {adminView && (
              <form action={stopViewingAction}>
                <button className="min-h-9 rounded-lg bg-white/15 px-3 text-xs font-bold ring-1 ring-white/50 hover:bg-white/25">
                  EVGO admin view · switch
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:flex lg:gap-8 lg:py-8">
        <aside className="mb-5 lg:sticky lg:top-24 lg:mb-0 lg:h-fit lg:w-48 lg:shrink-0">
          <p className="mb-2 hidden text-xs font-bold uppercase tracking-wide text-slate-500 lg:block">
            {user.name ?? user.phone}
          </p>
          <AdminNav items={ITEMS} root="/operator" label="Operator" />
        </aside>
        <div className="min-w-0 flex-1">
          {operator.status === "PENDING" && (
            <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              <b>Not on sale yet.</b> Add your buses, routes, pickup points, fares and departures. EVGO checks your
              details and switches on sales; customers can&apos;t see your buses until then.
            </p>
          )}
          {operator.status === "SUSPENDED" && (
            <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
              <b>Sales are paused by EVGO.</b> {operator.reviewNote ?? "Contact EVGO to resume."} Existing tickets stay
              valid.
            </p>
          )}
          {children}
        </div>
      </div>
    </>
  );
}
