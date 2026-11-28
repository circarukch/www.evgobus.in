import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/login/actions";
import { fmt, getDict } from "@/i18n";
import type { Dict } from "@/i18n/en";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDay, formatTime, istDateString, istInstant } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My trips" };

type Row = {
  b: {
    id: string;
    pnr: string;
    accessToken: string;
    status: string;
    totalPaise: number;
    rescheduledFromId: string | null;
    seats: { seatCode: string }[];
  };
  board: { stop: { name: string; city: string } };
  drop: { stop: { name: string; city: string } };
  boardAt: Date;
};

const STATUS_CLS: Record<string, string> = {
  CONFIRMED: "bg-leaf-50 text-leaf-700",
  PENDING_PAYMENT: "bg-amber-50 text-amber-800",
  CANCELLED: "bg-slate-100 text-slate-600",
  EXPIRED: "bg-slate-100 text-slate-600",
  RESCHEDULED: "bg-slate-100 text-slate-600",
  COMPLETED: "bg-brand-50 text-brand-800",
};

function Section({ title, items, t, locale }: { title: string; items: Row[]; t: Dict["trips"]; locale: string }) {
  return (
    <section className="mt-6">
      <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-slate-500 ring-1 ring-slate-900/5">{t.empty}</p>
      ) : (
        <ul className="mt-2 grid gap-3">
          {items.map(({ b, board, drop, boardAt }) => (
            <li key={b.id}>
              <Link
                href={`/booking/${b.pnr}?t=${b.accessToken}`}
                className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 transition hover:ring-brand-800/30"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-brand-900">
                    {board.stop.city} → {drop.stop.city}
                  </p>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLS[b.status]}`}>
                    {t[b.status as keyof Dict["trips"]] ?? b.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {formatDay(istDateString(boardAt), "long", locale)}, {formatTime(boardAt, locale)} · {board.stop.name}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  PNR <span className="font-mono font-semibold">{b.pnr}</span> ·{" "}
                  {fmt(t.seats, { list: b.seats.map((s) => s.seatCode).join(", ") })} ·{" "}
                  {b.rescheduledFromId ? t.dateChanged : formatPaise(b.totalPaise)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function TripsPage() {
  const [user, { t: tr, locale }] = await Promise.all([currentUser(), getDict()]);
  const t = tr.trips;
  if (!user) redirect("/login?next=/trips");

  const bookings = await db.booking.findMany({
    where: { OR: [{ userId: user.id }, { contactPhone: user.phone }], NOT: { status: "EXPIRED" } },
    include: {
      seats: true,
      trip: { include: { schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const now = new Date();
  const rows = bookings.map((b) => {
    const date = b.trip.serviceDate.toISOString().slice(0, 10);
    const stop = (seq: number) => b.trip.schedule.route.stops.find((s) => s.sequence === seq)!;
    const board = stop(b.fromSeq);
    const drop = stop(b.toSeq);
    const boardAt = istInstant(date, b.trip.schedule.departMinutes + board.offsetMinutes);
    return { b, board, drop, boardAt };
  });
  const upcoming = rows
    .filter((r) => r.boardAt > now && ["CONFIRMED", "PENDING_PAYMENT"].includes(r.b.status))
    .sort((x, y) => +x.boardAt - +y.boardAt);
  const past = rows.filter((r) => !upcoming.includes(r));

  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-900">{t.title}</h1>
          <p className="text-sm text-slate-600">+91 {user.phone}</p>
        </div>
        <form action={logoutAction}>
          <button className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-white">
            {t.logout}
          </button>
        </form>
      </div>
      <Link
        href="/rewards"
        className="mt-4 flex items-center justify-between rounded-2xl bg-gradient-to-r from-leaf-500 to-teal-brand p-4 font-bold text-white shadow-sm"
      >
        <span>EVGO Miles: {user.milesBalance.toLocaleString("en-IN")}</span>
        <span className="text-sm font-semibold text-white/90">Rewards and referrals →</span>
      </Link>
      <Section title={t.upcoming} items={upcoming} t={t} locale={locale} />
      <Section title={t.past} items={past} t={t} locale={locale} />
    </div>
  );
}
