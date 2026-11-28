import type { Metadata } from "next";
import Link from "next/link";
import { buyPassAction } from "@/app/passes/actions";
import { PassPayButton } from "@/components/PassPayButton";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { releaseLapsedPasses } from "@/lib/passes";
import { paymentsTestMode } from "@/lib/razorpay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Passes",
  description: "Commuter ride packs and student and senior discount passes for EVGO electric buses.",
};

const KIND_CLS: Record<string, string> = {
  COMMUTER: "from-brand-800 to-teal-brand",
  STUDENT: "from-teal-brand to-leaf-500",
  SENIOR: "from-brand-900 to-brand-700",
};

const STATUS: Record<string, string> = {
  PENDING_PAYMENT: "Waiting for payment",
  PENDING_VERIFICATION: "Paid · we're checking the ID (usually within a day)",
  ACTIVE: "Active",
  REJECTED: "Not approved · refunded",
  CANCELLED: "Cancelled",
};

const input =
  "min-h-11 w-full rounded-xl border-0 bg-white px-3 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-700";

export default async function PassesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const user = await currentUser();
  if (user) await releaseLapsedPasses(user.id);
  const [products, mine] = await Promise.all([
    db.passProduct.findMany({
      where: { active: true },
      include: { route: true },
      orderBy: [{ kind: "asc" }, { pricePaise: "asc" }],
    }),
    user
      ? db.userPass.findMany({ where: { userId: user.id }, include: { product: true }, orderBy: { createdAt: "desc" } })
      : Promise.resolve([]),
  ]);
  const testMode = paymentsTestMode();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-extrabold text-brand-950">Passes</h1>
      <p className="mt-2 max-w-2xl text-slate-700">
        Travel often? A pass makes every trip cheaper. Use it when you pay: pick your seat as usual and choose{" "}
        <b>Use pass</b>.
      </p>
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {mine.length > 0 && (
        <section id="mine" className="mt-8">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">My passes</h2>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {mine.map((p) => (
              <li
                key={p.id}
                className={`rounded-2xl bg-gradient-to-br ${KIND_CLS[p.product.kind]} p-5 text-white shadow`}
              >
                <p className="text-sm font-bold uppercase tracking-wide text-white/80">{p.product.name}</p>
                <p className="mt-1 text-xl font-extrabold">{p.holderName}</p>
                <p className="mt-1 text-sm text-white/90">{STATUS[p.status]}</p>
                {p.status === "ACTIVE" && (
                  <p className="mt-2 text-sm">
                    {p.product.kind === "COMMUTER" ? <b className="text-2xl">{p.ridesLeft} rides left · </b> : null}
                    valid till{" "}
                    {p.expiresAt!.toLocaleDateString("en-IN", {
                      timeZone: "UTC",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                )}
                {p.status === "PENDING_PAYMENT" && (
                  <div className="mt-3">
                    <PassPayButton passId={p.id} label={`Pay ${formatPaise(p.pricePaise)}`} testMode={testMode} />
                  </div>
                )}
                {p.reviewNote && <p className="mt-2 text-sm text-white/90">Note: {p.reviewNote}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        {products.map((pr) => (
          <article key={pr.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
            <div className={`bg-gradient-to-br ${KIND_CLS[pr.kind]} p-5 text-white`}>
              <p className="text-sm font-bold uppercase tracking-wide text-white/80">
                {pr.kind === "COMMUTER" ? "Commuter" : pr.kind === "STUDENT" ? "Student" : "Senior citizen"}
              </p>
              <h2 className="text-2xl font-extrabold">{pr.name}</h2>
              <p className="mt-1 text-3xl font-extrabold">
                {pr.pricePaise === 0 ? "Free" : formatPaise(pr.pricePaise)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-sm text-slate-700">{pr.description}</p>
              <ul className="mt-2 grid gap-1 text-sm text-slate-600">
                {pr.rides && <li>✓ {pr.rides} rides, each covers one seat</li>}
                {pr.discountBps && <li>✓ {pr.discountBps / 100}% off one seat on every booking</li>}
                <li>
                  ✓ Valid {pr.validDays} days from {pr.needsVerification ? "approval" : "purchase"}
                </li>
                {pr.route && <li>✓ On {pr.route.name}</li>}
                {pr.needsVerification && <li>✓ We check your ID once; carry it when you travel</li>}
              </ul>
              {user ? (
                <details className="mt-4">
                  <summary className="cursor-pointer list-none rounded-xl bg-brand-900 px-4 py-3 text-center font-bold text-white">
                    Get this pass
                  </summary>
                  <form action={buyPassAction} className="mt-3 grid gap-2">
                    <input type="hidden" name="productId" value={pr.id} />
                    <label className="grid gap-1 text-xs font-semibold text-slate-600">
                      Pass holder&apos;s name (as on ID)
                      <input name="name" required className={input} />
                    </label>
                    {(pr.minAge || pr.maxAge) && (
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        Age
                        <input
                          name="age"
                          type="number"
                          required
                          min={pr.minAge ?? 1}
                          max={pr.maxAge ?? 120}
                          className={input}
                        />
                      </label>
                    )}
                    {pr.needsVerification && (
                      <label className="grid gap-1 text-xs font-semibold text-slate-600">
                        {pr.kind === "STUDENT"
                          ? "College / school ID number"
                          : "Aadhaar last 4 digits or senior citizen card number"}
                        <input name="idNumber" required className={input} />
                      </label>
                    )}
                    <button className="min-h-11 rounded-xl bg-leaf-500 px-4 font-bold text-brand-950">Continue</button>
                  </form>
                </details>
              ) : (
                <Link
                  href="/login?next=/passes"
                  className="mt-4 block rounded-xl bg-brand-900 px-4 py-3 text-center font-bold text-white"
                >
                  Log in to get this pass
                </Link>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
