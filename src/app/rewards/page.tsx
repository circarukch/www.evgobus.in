import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShareLink } from "@/components/ShareLink";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  MAX_REDEEM_SHARE,
  REFERRAL_MILES,
  TIERS,
  ensureReferralCode,
  nextTier,
  releaseLapsedMiles,
  tierForTrips,
  tripsThisYear,
} from "@/lib/miles";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "EVGO Miles" };

const KIND: Record<string, string> = {
  EARN: "Earned on a trip",
  REDEEM: "Used at checkout",
  RETURN: "Returned",
  REVERSE: "Trip cancelled",
  REFERRAL: "Referral bonus",
  ADJUSTMENT: "Adjustment",
};

const TIER_CLS: Record<string, string> = {
  Green: "from-leaf-500 to-teal-brand",
  Silver: "from-slate-400 to-slate-600",
  Gold: "from-amber-400 to-amber-600",
};

export default async function RewardsPage() {
  const me = await currentUser();
  if (!me) redirect("/login?next=/rewards");
  await releaseLapsedMiles(me.id);
  const [user, trips, ledger, code, friends] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: me.id } }),
    tripsThisYear(me.id),
    db.milesLedger.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    ensureReferralCode(me.id),
    db.user.count({ where: { referredById: me.id } }),
  ]);
  const pnrs = new Map(
    (
      await db.booking.findMany({
        where: { id: { in: ledger.flatMap((l) => (l.bookingId ? [l.bookingId] : [])) } },
        select: { id: true, pnr: true },
      })
    ).map((b) => [b.id, b.pnr]),
  );
  const tier = tierForTrips(trips);
  const next = nextTier(trips);
  const link = `${siteUrl()}/r/${code}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <section className={`rounded-3xl bg-gradient-to-br ${TIER_CLS[tier.name]} p-6 text-white shadow-lg`}>
        <p className="text-sm font-bold uppercase tracking-widest text-white/80">EVGO Miles · {tier.name}</p>
        <p className="mt-2 text-5xl font-extrabold tabular-nums">{user.milesBalance.toLocaleString("en-IN")}</p>
        <p className="text-white/90">miles · worth ₹{user.milesBalance.toLocaleString("en-IN")} off your next trips</p>
        <div className="mt-5">
          <div className="h-2 overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: `${next ? Math.min(100, (trips / next.minTrips) * 100) : 100}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-white/90">
            {next
              ? `${trips} trip${trips === 1 ? "" : "s"} in the last 12 months. ${next.minTrips - trips} more to reach ${next.name}.`
              : `${trips} trips in the last 12 months. You're at our top tier.`}
          </p>
        </div>
      </section>

      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        {TIERS.map((t) => (
          <div
            key={t.name}
            className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ${t.name === tier.name ? "ring-2 ring-leaf-500" : "ring-slate-900/5"}`}
          >
            <p className="font-extrabold text-brand-950">{t.name}</p>
            <p className="text-xs text-slate-500">{t.minTrips === 0 ? "Everyone" : `${t.minTrips}+ trips a year`}</p>
            <ul className="mt-2 grid gap-1 text-sm text-slate-700">
              {t.perks.map((p) => (
                <li key={p}>✓ {p}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
        <h2 className="text-lg font-bold text-brand-900">Ride together, earn together</h2>
        <p className="mt-1 text-sm text-slate-600">
          Share your link. When a friend books their first EVGO trip with it, you both get {REFERRAL_MILES} miles.
          {friends > 0 && ` ${friends} friend${friends === 1 ? "" : "s"} joined with your link so far.`}
        </p>
        <ShareLink
          url={link}
          text={`Travel electric with EVGO. Book with my link and we both get ${REFERRAL_MILES} miles:`}
        />
      </section>

      <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
        <h2 className="text-lg font-bold text-brand-900">How miles work</h2>
        <ul className="mt-2 grid gap-1.5 text-sm text-slate-700">
          <li>
            Earn 1 mile for every ₹10 of fare, more at Silver and Gold. Miles appear as soon as your ticket is
            confirmed.
          </li>
          <li>
            1 mile = ₹1. Use them when you pay, for up to {Math.round(MAX_REDEEM_SHARE * 100)}% of the fare. You need to
            be logged in with the number you book with.
          </li>
          <li>
            Cancel a trip and the miles it earned are taken back; miles you spent on it come back with the refund.
          </li>
          <li>Tiers are based on trips in the last 12 months.</li>
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Recent activity</h2>
        {ledger.length === 0 ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-slate-500 ring-1 ring-slate-900/5">
            No miles yet.{" "}
            <Link href="/" className="font-semibold text-brand-800 hover:underline">
              Book a trip
            </Link>{" "}
            to start earning.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 rounded-2xl bg-white shadow-sm ring-1 ring-slate-900/5">
            {ledger.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span>
                  <b>{KIND[l.kind]}</b>
                  <span className="block text-xs text-slate-500">
                    {l.bookingId && pnrs.get(l.bookingId)
                      ? `${pnrs.get(l.bookingId)} · `
                      : l.note
                        ? `${l.note} · `
                        : ""}
                    {l.createdAt.toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </span>
                <span className={`font-bold tabular-nums ${l.miles < 0 ? "text-slate-600" : "text-leaf-700"}`}>
                  {l.miles > 0 ? "+" : "−"}
                  {Math.abs(l.miles)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
