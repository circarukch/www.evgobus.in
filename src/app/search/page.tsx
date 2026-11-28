import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SearchForm, type TimeMode } from "@/components/SearchForm";
import { TripCard } from "@/components/TripCard";
import { fmt, getDict } from "@/i18n";
import { formatPaise } from "@/lib/money";
import { dateSummaries, listPlaces, parsePlace, searchTrips, type SearchMode } from "@/lib/search";
import { addDays, formatClock, formatDay, istDateString, isValidDateString, parseTime } from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = {
  from?: string;
  to?: string;
  date?: string;
  mode?: string;
  time?: string;
  /** "oneway" (default), "round" or "pass". */
  trip?: string;
  /** Round trip: the return date. */
  ret?: string;
  /** Round trip: "return" once the onward leg is booked. */
  leg?: string;
  /** Round trip, return leg: the onward booking's PNR, for display. */
  onward?: string;
  /** "1": women travelling mode. */
  women?: string;
};

export const metadata: Metadata = { title: "Search buses" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const [places, { t, locale }] = await Promise.all([listPlaces(), getDict()]);
  const day = (d: string, style: "short" | "long" = "short") => formatDay(d, style, locale);
  const today = istDateString();

  if (params.trip === "pass") redirect("/passes");

  const date = isValidDateString(params.date) && params.date >= today ? params.date : today;
  // The time is optional: with no mode (or "any") this is a plain date search.
  const parsedTime = parseTime(params.time);
  const timeMode: TimeMode =
    params.mode === "arrive" ? "arrive" : params.mode === "depart" && parsedTime !== null ? "depart" : "any";
  const mode: SearchMode = timeMode === "arrive" ? "arrive" : "depart";
  const time = timeMode === "any" ? null : parsedTime;

  const returnLeg = params.trip === "round" && params.leg === "return";
  const ret = params.trip === "round" && !returnLeg && isValidDateString(params.ret) ? params.ret : null;
  const roundTrip = returnLeg || ret !== null;
  const women = params.women === "1";
  const onwardPnr = returnLeg && params.onward && /^[A-Z0-9]{4,12}$/.test(params.onward) ? params.onward : null;
  const from = parsePlace(params.from);
  const to = parsePlace(params.to);
  const fromPlace = places.find((p) => p.value === params.from);
  const toPlace = places.find((p) => p.value === params.to);

  const result = from && to && fromPlace && toPlace ? await searchTrips({ from, to, date, mode, time }) : null;

  const stripDates = [-1, 0, 1, 2, 3].map((o) => addDays(date, o)).filter((d) => d >= today);
  const summaries = from && to && result ? await dateSummaries(from, to, stripDates) : {};

  const linkFor = (d: string) =>
    `/search?${new URLSearchParams({
      from: params.from ?? "",
      to: params.to ?? "",
      date: d,
      mode: timeMode,
      ...(time !== null ? { time: formatClock(time) } : {}),
      ...(ret ? { trip: "round", ret: ret < d ? d : ret } : {}),
      ...(returnLeg ? { trip: "round", leg: "return", ...(onwardPnr ? { onward: onwardPnr } : {}) } : {}),
      ...(women ? { women: "1" } : {}),
    })}`;
  // Onward leg of a round trip: the seat page carries the return date through to the ticket.
  const bookExtra = {
    ...(ret && ret >= date ? { ret } : {}),
    ...(women ? { women: "1" } : {}),
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
      <details className="group mb-5 rounded-3xl" open={!result}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl bg-brand-900 px-4 py-3 text-white [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block truncate font-bold">
              {fromPlace?.label ?? t.search.from} → {toPlace?.label ?? t.search.to}
            </span>
            <span className="block text-xs text-brand-100/80">
              {timeMode === "arrive"
                ? fmt(t.search.summaryReachBy, {
                    time: time !== null ? formatClock(time) : t.search.endOfDay,
                    date: day(date, "long"),
                  })
                : time !== null
                  ? fmt(t.search.summaryAfter, { date: day(date, "long"), time: formatClock(time) })
                  : day(date, "long")}
              {ret && ` · ${fmt(t.search.summaryReturn, { date: day(ret, "long") })}`}
            </span>
          </span>
          <span className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold group-open:hidden">
            {t.search.edit}
          </span>
        </summary>
        <div className="mt-3">
          <SearchForm
            compact
            places={places}
            minDate={today}
            initial={{
              from: params.from ?? "",
              to: params.to ?? "",
              date,
              trip: ret ? "round" : "oneway",
              ret: ret ?? undefined,
              timeMode,
              time: time !== null ? formatClock(time) : "",
              women,
            }}
          />
        </div>
      </details>

      {roundTrip && (
        <div className="mb-4">
          <ol className="grid grid-cols-2 gap-2 text-sm">
            <li
              className={`rounded-xl px-3 py-2 ring-1 ${
                returnLeg ? "bg-leaf-50 text-leaf-800 ring-leaf-500/30" : "bg-brand-900 text-white ring-brand-900"
              }`}
            >
              <span className="block font-bold">
                {returnLeg ? "✓ " : "1 · "}
                {t.search.legOnward}
              </span>
              <span className={`block truncate text-xs ${returnLeg ? "" : "text-brand-100/80"}`}>
                {returnLeg ? (onwardPnr ? fmt(t.search.onwardBooked, { pnr: onwardPnr }) : "") : day(date)}
              </span>
            </li>
            <li
              className={`rounded-xl px-3 py-2 ring-1 ${
                returnLeg ? "bg-brand-900 text-white ring-brand-900" : "bg-white text-brand-900 ring-slate-900/5"
              }`}
            >
              <span className="block font-bold">2 · {t.search.legReturn}</span>
              <span className={`block truncate text-xs ${returnLeg ? "text-brand-100/80" : "text-slate-500"}`}>
                {returnLeg ? day(date) : ret ? day(ret) : ""}
              </span>
            </li>
          </ol>
          <p className="mt-2 text-xs text-slate-600">{returnLeg ? t.search.returnHint : t.search.onwardHint}</p>
        </div>
      )}

      {result && (
        <>
          <nav
            aria-label={t.search.changeDate}
            className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
          >
            {stripDates.map((d) => {
              const active = d === date;
              const sum = summaries[d];
              return (
                <Link
                  key={d}
                  href={linkFor(d)}
                  aria-current={active ? "date" : undefined}
                  className={`flex min-w-[6.5rem] shrink-0 flex-col rounded-xl px-3 py-2 text-sm ring-1 transition ${
                    active
                      ? "bg-leaf-500 text-brand-950 ring-leaf-500"
                      : "bg-white text-brand-900 ring-slate-900/5 hover:bg-leaf-50"
                  }`}
                >
                  <span className="font-semibold">{day(d)}</span>
                  <span className={`text-xs ${active ? "text-brand-950/80" : "text-slate-500"}`}>
                    {sum?.minFarePaise != null
                      ? fmt(t.search.fromFare, { fare: formatPaise(sum.minFarePaise) })
                      : t.search.noSeats}
                  </span>
                  {sum && sum.buses > 0 && (
                    <span
                      className={`text-[11px] ${active ? "text-brand-950/70" : sum.seatsLeft < 20 ? "text-amber-700" : "text-slate-400"}`}
                    >
                      {fmt(sum.buses === 1 ? t.search.busesSeatsOne : t.search.busesSeats, {
                        buses: sum.buses,
                        seats: sum.seatsLeft,
                      })}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <p className="mb-3 text-sm text-slate-600">
            {result.options.length === 0
              ? t.search.noneMatch
              : mode === "arrive"
                ? fmt(result.options.length === 1 ? t.search.arriveCountOne : t.search.arriveCount, {
                    n: result.options.length,
                  })
                : fmt(result.options.length === 1 ? t.search.departCountOne : t.search.departCount, {
                    n: result.options.length,
                    date: day(date, "long"),
                  })}
          </p>

          {result.options.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-900/5">
              <p className="font-bold text-brand-900">{t.search.noneTitle}</p>
              <p className="mt-1 text-sm text-slate-600">
                {mode === "arrive" ? t.search.noneArrive : t.search.noneDepart}
              </p>
              <Link
                href={linkFor(addDays(date, 1))}
                className="mt-4 inline-block rounded-xl bg-brand-900 px-5 py-2.5 text-sm font-bold text-white"
              >
                {fmt(t.search.tryDate, { date: day(addDays(date, 1)) })}
              </Link>
            </div>
          ) : (
            <div className="grid gap-3">
              {result.options.map((trip) => (
                <TripCard
                  key={trip.key}
                  trip={trip}
                  best={trip.key === result.bestKey}
                  t={t.trip}
                  locale={locale}
                  extra={bookExtra}
                  women={women}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
