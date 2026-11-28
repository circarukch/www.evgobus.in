import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { applyAction } from "@/app/operator/actions";
import { Card, Flash, btn, input, label } from "@/components/admin/ui";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sell your bus seats on EVGO", robots: { index: false } };

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/operator/apply");
  if (user.role === "OPERATOR" || user.role === "ADMIN") redirect("/operator");
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <div className="mb-5 rounded-3xl bg-gradient-to-br from-brand-900 via-brand-800 to-teal-brand p-5 text-white sm:p-7">
        <p className="text-xs font-bold uppercase tracking-wide text-white/80">For bus operators</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Sell your bus seats on EVGO</h1>
        <p className="mt-2 text-sm text-white/90">
          Add your buses and seat layouts, routes, pickup and drop points, fares and timings. See every booking and
          download reports. Your buses go on sale once EVGO has checked your details.
        </p>
      </div>
      <Flash error={sp.error} />
      <Card>
        <form action={applyAction} className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Brand name (shown to customers)
            <input name="name" required className={input} placeholder="e.g. Sri Krishna Travels" />
          </label>
          <label className={label}>
            Registered company name
            <input name="legalName" className={input} />
          </label>
          <label className={label}>
            Contact person
            <input name="contactName" required defaultValue={user.name ?? ""} className={input} />
          </label>
          <label className={label}>
            Mobile (you log in with this)
            <input value={user.phone} readOnly className={`${input} bg-slate-50`} />
          </label>
          <label className={label}>
            Email
            <input name="email" type="email" defaultValue={user.email ?? ""} className={input} />
          </label>
          <label className={label}>
            GSTIN (optional)
            <input name="gstin" className={`${input} uppercase`} />
          </label>
          <label className={label}>
            Home city
            <input name="city" className={input} />
          </label>
          <label className={label}>
            Number of buses
            <input name="fleetSize" inputMode="numeric" className={input} />
          </label>
          <button className={`${btn} w-fit sm:col-span-2`}>Apply and start setting up</button>
        </form>
      </Card>
    </div>
  );
}
