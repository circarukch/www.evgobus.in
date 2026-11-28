import { HOUSE_OPERATOR_ID } from "@/lib/operators";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SeatPicker, type StopOption } from "@/components/SeatPicker";
import { WaitlistForm } from "@/components/WaitlistForm";
import { fmt, getDict } from "@/i18n";
import { currentUser } from "@/lib/auth";
import { FLEXI_PAISE_PER_SEAT } from "@/lib/booking";
import { MAX_SEATS_PER_BOOKING, getTripContext } from "@/lib/trips";
import { formatDay, formatDuration, formatTime, istDateString, isValidDateString } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose seats" };

type Props = {
  params: Promise<{ scheduleId: string; date: string }>;
  searchParams: Promise<{ from?: string; to?: string; ret?: string; women?: string }>;
};

export default async function BookPage({ params, searchParams }: Props) {
  const { scheduleId, date } = await params;
  const { from, to, ret, women } = await searchParams;
  const ctx = await getTripContext(scheduleId, date, from, to);
  if (!ctx) notFound();
  const [user, { t, locale }] = await Promise.all([currentUser(), getDict()]);
  const full = ctx.taken.length >= ctx.seatCount;

  const opt = (s: (typeof ctx.stops)[number]): StopOption => ({
    slug: s.slug,
    name: s.name,
    city: s.city,
    time: formatTime(s.at, locale),
  });
  const minutes = Math.round((ctx.drop.at.getTime() - ctx.board.at.getTime()) / 60_000);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-brand-800 hover:underline">
        {t.seat.newSearch}
      </Link>
      <header className="mt-2 rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-teal-brand p-4 text-white sm:p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-white/70">
          {formatDay(istDateString(ctx.board.at), "long", locale)} ·{" "}
          {ctx.schedule.route.operator.id === HOUSE_OPERATOR_ID ? t.seat.coach : ctx.schedule.route.operator.name}
        </p>
        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="min-w-0">
            <p className="whitespace-nowrap text-xl font-extrabold sm:text-2xl">{formatTime(ctx.board.at, locale)}</p>
            <p className="truncate text-sm text-white/85">
              {ctx.board.name}, {ctx.board.city}
            </p>
          </div>
          <p className="text-center text-xs text-white/80">{formatDuration(minutes)}</p>
          <div className="min-w-0 text-right">
            <p className="whitespace-nowrap text-xl font-extrabold sm:text-2xl">{formatTime(ctx.drop.at, locale)}</p>
            <p className="truncate text-sm text-white/85">
              {ctx.drop.name}, {ctx.drop.city}
            </p>
          </div>
        </div>
        {ctx.hubs.length > 0 && (
          <p className="mt-3 text-xs text-white/85">
            {fmt(t.seat.chargingBreak, {
              list: ctx.hubs.map((h) => fmt(t.seat.hubItem, { min: h.haltMinutes, hub: h.name })).join(", "),
            })}
          </p>
        )}
      </header>

      {!ctx.bookingOpen && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{t.seat.closed}</p>
      )}

      {full && ctx.bookingOpen && (
        <div className="mt-5">
          <WaitlistForm
            scheduleId={scheduleId}
            serviceDate={date}
            from={ctx.board.slug}
            to={ctx.drop.slug}
            phone={user?.phone}
          />
        </div>
      )}

      <div className="mt-5">
        <SeatPicker
          key={`${ctx.board.slug}-${ctx.drop.slug}`}
          scheduleId={scheduleId}
          serviceDate={date}
          seatMap={ctx.seatMap}
          taken={ctx.taken}
          takenGender={ctx.takenGender}
          women={women === "1"}
          farePaise={ctx.farePaise}
          maxSeats={MAX_SEATS_PER_BOOKING}
          board={opt(ctx.board)}
          drop={opt(ctx.drop)}
          boardOptions={ctx.boardOptions.map(opt)}
          dropOptions={ctx.dropOptions.map(opt)}
          bookingOpen={ctx.bookingOpen}
          flexiPaise={FLEXI_PAISE_PER_SEAT}
          phone={user?.phone}
          email={user?.email}
          ret={isValidDateString(ret) && ret >= date ? ret : undefined}
        />
      </div>
    </div>
  );
}
