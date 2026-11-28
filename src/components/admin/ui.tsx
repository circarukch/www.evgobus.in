import Link from "next/link";

export const btn =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-900 px-4 text-sm font-bold text-white hover:bg-brand-950 disabled:opacity-50";
export const btnGhost =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-white px-4 text-sm font-bold text-brand-900 ring-1 ring-slate-300 hover:bg-brand-50";
export const btnDanger =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800";
export const input =
  "min-h-10 w-full rounded-xl border-0 bg-white px-3 text-sm text-slate-900 ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-700";
export const label = "grid gap-1 text-xs font-semibold text-slate-600";

export function PageTitle({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-950">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Card({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5 ${className}`}>
      {title && <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-brand-950 tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/** Result of the last action, carried in ?ok= or ?error=. */
export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={`mb-4 rounded-xl px-4 py-3 text-sm font-semibold ${
        error ? "bg-red-50 text-red-800 ring-1 ring-red-200" : "bg-leaf-50 text-leaf-700 ring-1 ring-leaf-100"
      }`}
    >
      {error ?? ok}
    </p>
  );
}

export function Pill({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "green" | "amber" | "red" | "blue";
}) {
  const cls = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-leaf-50 text-leaf-700",
    amber: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700",
    blue: "bg-brand-50 text-brand-900",
  }[tone];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{children}</span>;
}

export const STATUS_TONE: Record<string, "slate" | "green" | "amber" | "red" | "blue"> = {
  CONFIRMED: "green",
  PENDING_PAYMENT: "amber",
  CANCELLED: "red",
  EXPIRED: "slate",
  RESCHEDULED: "slate",
  COMPLETED: "blue",
  SCHEDULED: "blue",
  CANCELLED_TRIP: "red",
};

export function Table({ head, children }: { head: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
            {head.map((h, i) => (
              <th key={i} className="px-3 py-2 font-semibold first:pl-4 sm:first:pl-3">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

export const td = "px-3 py-2.5 align-top first:pl-4 sm:first:pl-3";

export function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${active ? "bg-brand-900 text-white" : "bg-white text-brand-900 ring-1 ring-slate-200 hover:bg-brand-50"}`}
    >
      {children}
    </Link>
  );
}
