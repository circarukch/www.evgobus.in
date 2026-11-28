import type { Metadata } from "next";
import { AdminNav, type NavItem } from "@/components/admin/AdminNav";
import { requireAgentPage } from "@/lib/agent";
import { formatPaise } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Agent dashboard", template: "%s · EVGO Agent" },
  robots: { index: false },
};

const ITEMS: NavItem[] = [
  { href: "/agent", label: "Dashboard" },
  { href: "/agent/bulk", label: "Bulk booking" },
  { href: "/agent/activity", label: "Activity" },
  { href: "/agent/wallet", label: "Wallet & API" },
];

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  const { agent } = await requireAgentPage();
  return (
    <>
      <div className="bg-gradient-to-r from-brand-800 via-teal-brand to-leaf-400 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/80">Agent Dashboard</p>
            <p className="truncate text-lg font-extrabold">{agent.name}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-white/80">Wallet</p>
            <p className="text-lg font-extrabold tabular-nums">{formatPaise(agent.balancePaise)}</p>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:flex lg:gap-8 lg:py-8">
        <aside className="mb-5 lg:sticky lg:top-24 lg:mb-0 lg:h-fit lg:w-44 lg:shrink-0">
          <AdminNav items={ITEMS} root="/agent" label="Agent" />
        </aside>
        <div className="min-w-0 flex-1">
          {!agent.active && (
            <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
              Your account is paused. Contact EVGO to start selling again.
            </p>
          )}
          {children}
        </div>
      </div>
    </>
  );
}
