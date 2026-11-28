import type { Metadata } from "next";
import { AdminNav, type NavItem } from "@/components/admin/AdminNav";
import { requireStaff } from "@/lib/staff";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { default: "Admin Dashboard", template: "%s · EVGO Admin" },
  robots: { index: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const admin = user.role === "ADMIN";
  const items: NavItem[] = [
    { href: "/admin", label: "Admin Dashboard" },
    ...(admin ? [{ href: "/admin/users", label: "Users & roles" }] : []),
    { href: "/admin/customers", label: "Customer Database" },
    ...(admin
      ? [
          { href: "/admin/operators", label: "Operator Database" },
          { href: "/admin/agents", label: "Agent Database" },
        ]
      : []),
    { href: "/admin/trips", label: "Trips" },
    { href: "/admin/bookings", label: "Bookings" },
    { href: "/admin/schedules", label: "Schedules" },
    { href: "/admin/buses", label: "Buses" },
    ...(admin ? [{ href: "/admin/routes", label: "Routes & fares" }] : []),
    { href: "/admin/passes", label: "Passes" },
    { href: "/conductor", label: "Boarding" },
    { href: "/admin/reports", label: "Reports" },
    ...(admin
      ? [
          { href: "/admin/staff", label: "Staff" },
          { href: "/admin/audit", label: "Audit log" },
          { href: "/operator", label: "Open Operator Dashboard" },
        ]
      : []),
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:flex lg:gap-8 lg:py-8">
      <aside className="mb-5 lg:sticky lg:top-24 lg:mb-0 lg:h-fit lg:w-48 lg:shrink-0">
        <p className="mb-2 hidden text-xs font-bold uppercase tracking-wide text-slate-500 lg:block">
          {admin ? "Admin" : "EVGO staff"} · {user.name ?? user.phone}
        </p>
        <AdminNav items={items} />
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
