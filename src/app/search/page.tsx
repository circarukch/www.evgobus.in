import type { Metadata } from "next";
import Link from "next/link";
import { SearchForm } from "@/components/SearchForm";
import { TripCard } from "@/components/TripCard";
import { formatPaise } from "@/lib/money";
import { dateSummaries, listPlaces, parsePlace, searchTrips, type SearchMode } from "@/lib/search";
import { addDays, formatClock, formatDay, istDateString, isValidDateString, parseTime } from "@/lib/time";

export const dynamic = "force-dynamic";

type Params = { from?: string; to?: string; date?: string; mode?: string; time?: string };

export const metadata: Metadata = { title: "Search buses" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const places = await listPlaces();
  const today = istDateString();

  const mode: SearchMode = params.mode === "depart" ? "depart" : "arrive";
  const date = isValidDateString(params.date) && params.date >= today ? params.date : today;
  const time = parseTime(params.time);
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
      mode,
      ...(time !== null ? { time: formatClock(time) } : {}),
    })}`;

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
      <details className="group mb-5 rounded-3xl" open={!result}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl bg-brand-900 px-4 py-3 text-white [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block truncate font-bold">
              {fromPlace?.label ?? "From"} → {toPlace?.label ?? "To"}
            </span>
            <span className="block text-xs text-brand-100/80">
              {mode === "arrive"
                ? `Reach by ${time !== null ? formatClock(time) : "end of day"}, ${formatDay(date, "long")}`
                : `${formatDay(date, "long")}${time !== null ? `, after ${formatClock(time)}` : ""}`}
            </span>
          </span>
          <span className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold group-open:hidden">
            Edit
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
              mode,
              time: time !== null ? formatClock(time) : "",
            }}
          />
        </div>
      </details>

      {result && (
        <>
          <nav
            aria-label="Change date"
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
                  <span className="font-semibold">{formatDay(d)}</span>
                  <span className={`text-xs ${active ? "text-brand-950/80" : "text-slate-500"}`}>
                    {sum?.minFarePaise != null ? `from ${formatPaise(sum.minFarePaise)}` : "No seats"}
                  </span>
                  {sum && sum.buses > 0 && (
                    <span
                      className={`text-[11px] ${active ? "text-brand-950/70" : sum.seatsLeft < 20 ? "text-amber-700" : "text-slate-400"}`}
                    >
                      {sum.buses} bus{sum.buses > 1 ? "es" : ""} · {sum.seatsLeft} seats
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <p className="mb-3 text-sm text-slate-600">
            {result.options.length === 0
              ? "No buses match."
              : mode === "arrive"
                ? `${result.options.length} bus${result.options.length === 1 ? "" : "es"} get you there in time. The best fit is first.`
                : `${result.options.length} bus${result.options.length === 1 ? "" : "es"} on ${formatDay(date, "long")}.`}
          </p>

          {result.options.length === 0 ? (
            <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-900/5">
              <p className="font-bold text-brand-900">No buses for this search</p>
              <p className="mt-1 text-sm text-slate-600">
                {mode === "arrive"
                  ? "Try a later reach-by time, or switch to Leave on to see every bus that day."
                  : "Try another date, or search by Reach by instead."}
              </p>
              <Link
                href={linkFor(addDays(date, 1))}
                className="mt-4 inline-block rounded-xl bg-brand-900 px-5 py-2.5 text-sm font-bold text-white"
              >
                Try {formatDay(addDays(date, 1))}
              </Link>
            </div>
          ) : (
            <div className="grid gap-3">
              {result.options.map((trip) => (
                <TripCard key={trip.key} trip={trip} best={trip.key === result.bestKey} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
