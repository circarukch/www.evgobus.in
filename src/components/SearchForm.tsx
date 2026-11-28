"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fmt } from "@/i18n/fmt";
import { useI18n } from "@/i18n/client";
import type { Place } from "@/lib/search";

export type TripType = "oneway" | "round" | "pass";
/** "any" is a plain date search; the other two add a reach-by or leave-after time. */
export type TimeMode = "any" | "arrive" | "depart";

type Props = {
  places: Place[];
  minDate: string;
  initial: {
    from: string;
    to: string;
    date: string;
    trip?: TripType;
    /** Return date, for a round trip. */
    ret?: string;
    timeMode: TimeMode;
    time: string;
    /** Women travelling mode. */
    women?: boolean;
  };
  compact?: boolean;
};

const fieldLabel = "block text-xs font-semibold uppercase tracking-wide text-slate-500";
const fieldInput =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base font-medium text-slate-900 shadow-sm transition focus:border-leaf-500 focus:outline-none focus:ring-2 focus:ring-leaf-400/40";

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const addOneDay = (date: string) => addDays(date, 1);

/** The next Saturday after tomorrow (or Sunday, when tomorrow is Saturday). */
function weekendDate(today: string) {
  const tomorrow = addOneDay(today);
  const dow = new Date(`${tomorrow}T00:00:00Z`).getUTCDay();
  if (dow === 6) return addOneDay(tomorrow);
  return addDays(tomorrow, (6 - dow + 7) % 7 || 7);
}

type DateSummary = { minFarePaise: number | null; seatsLeft: number; buses: number };

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

/**
 * A plain GET form, so search works even before JavaScript loads (or on old
 * browsers): the trip type and time choices are real radio buttons.
 * JavaScript only shows and hides the fields that each choice needs.
 */
export function SearchForm({ places, minDate, initial, compact = false }: Props) {
  const { t } = useI18n();
  const [trip, setTrip] = useState<TripType>(initial.trip ?? "oneway");
  const [timeMode, setTimeMode] = useState<TimeMode>(initial.timeMode);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [date, setDate] = useState(initial.date);
  const [ret, setRet] = useState(initial.ret || addOneDay(initial.date));
  const [time, setTime] = useState(initial.time || "09:00");
  const [women, setWomen] = useState(Boolean(initial.women));
  const [summaries, setSummaries] = useState<Record<string, DateSummary>>({});

  const quickDates: [string, string][] = [
    [minDate, t.search.today],
    [addOneDay(minDate), t.search.tomorrow],
    [
      weekendDate(minDate),
      new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
        new Date(`${weekendDate(minDate)}T00:00:00Z`),
      ),
    ],
  ];
  const quickKey = quickDates.map(([d]) => d).join(",");

  // Live lowest fare and seats for each quick date, refreshed when the route changes.
  useEffect(() => {
    if (!from || !to) return;
    const ctrl = new AbortController();
    fetch(`/api/date-fares?${new URLSearchParams({ from, to, dates: quickKey })}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { dates: {} }))
      .then((j: { dates: Record<string, DateSummary> }) => setSummaries(j.dates ?? {}))
      .catch(() => {});
    return () => ctrl.abort();
  }, [from, to, quickKey]);

  const cities = places.filter((p) => p.kind === "city");
  const sameCity =
    from && to && places.find((p) => p.value === from)?.city === places.find((p) => p.value === to)?.city;
  const badReturn = trip === "round" && ret < date;

  function swap() {
    setFrom(to);
    setTo(from);
  }

  function pickDate(next: string) {
    setDate(next);
    if (ret < next) setRet(next);
  }

  const tripOptions: [TripType, string][] = [
    ["oneway", t.search.oneWay],
    ["round", t.search.roundTrip],
    ["pass", t.search.pass],
  ];
  const timeOptions: [TimeMode, string][] = [
    ["any", t.search.anyTime],
    ["arrive", t.search.reachByAt],
    ["depart", t.search.leaveAfterAt],
  ];

  return (
    <form
      action="/search"
      method="get"
      className="rounded-3xl bg-white p-4 shadow-xl shadow-brand-900/10 ring-1 ring-slate-900/5 sm:p-6"
    >
      <fieldset className="mb-4">
        <legend className="sr-only">{t.search.tripType}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {tripOptions.map(([value, label]) => (
            <label key={value} className="inline-flex cursor-pointer items-center gap-2 py-1 text-sm font-semibold">
              <input
                type="radio"
                name="trip"
                value={value}
                checked={trip === value}
                onChange={() => setTrip(value)}
                className="h-5 w-5 cursor-pointer accent-brand-800"
              />
              <span className={trip === value ? "text-brand-900" : "text-slate-600"}>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
        <label className="block">
          <span className={fieldLabel}>{t.search.from}</span>
          <select name="from" required value={from} onChange={(e) => setFrom(e.target.value)} className={fieldInput}>
            <option value="" disabled>
              {t.search.fromPlaceholder}
            </option>
            <PlaceOptions places={places} cities={cities} anyPoint={t.search.anyPoint} />
          </select>
        </label>

        <button
          type="button"
          onClick={swap}
          aria-label={t.search.swap}
          className="mx-auto -my-1 grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-brand-900 shadow-sm transition hover:bg-brand-50 md:mb-1"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 rotate-90 md:rotate-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M7 7h13l-4-4M17 17H4l4 4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <label className="block">
          <span className={fieldLabel}>{t.search.to}</span>
          <select name="to" required value={to} onChange={(e) => setTo(e.target.value)} className={fieldInput}>
            <option value="" disabled>
              {t.search.toPlaceholder}
            </option>
            <PlaceOptions places={places} cities={cities} anyPoint={t.search.anyPoint} />
          </select>
        </label>
      </div>

      {trip === "pass" ? (
        <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-gradient-to-br from-brand-50 to-leaf-50 p-4 ring-1 ring-leaf-500/20 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-bold text-brand-900">{t.search.passTitle}</p>
            <p className="mt-0.5 text-sm text-slate-600">{t.search.passBody}</p>
          </div>
          <Link
            href="/passes"
            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-leaf-500 px-6 text-base font-bold text-brand-950 shadow-lg shadow-leaf-500/30 transition hover:bg-leaf-400"
          >
            {t.search.seePasses}
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <label className="block">
              <span className={fieldLabel}>{timeMode === "arrive" ? t.search.reachOn : t.search.departOn}</span>
              <input
                type="date"
                name="date"
                required
                min={minDate}
                value={date}
                onChange={(e) => pickDate(e.target.value)}
                className={fieldInput}
              />
            </label>
            {trip === "round" ? (
              <label className="block">
                <span className={fieldLabel}>{t.search.returnOn}</span>
                <input
                  type="date"
                  name="ret"
                  required
                  min={date || minDate}
                  value={ret}
                  onChange={(e) => setRet(e.target.value)}
                  className={fieldInput}
                />
              </label>
            ) : (
              <button
                type="button"
                onClick={() => setTrip("round")}
                className="block rounded-xl text-left"
                aria-label={t.search.roundTrip}
              >
                <span className={fieldLabel}>{t.search.returnOn}</span>
                <span className="mt-1 flex min-h-[2.875rem] items-center rounded-xl border border-dashed border-slate-300 px-3 text-sm font-semibold text-brand-800 transition hover:border-leaf-500 hover:bg-leaf-50">
                  + {t.search.roundTrip}
                </span>
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label={t.search.quickDates}
            className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
          >
            {quickDates.map(([d, label]) => {
              const sum = from && to && !sameCity ? summaries[d] : undefined;
              const none = sum !== undefined && sum.buses === 0;
              const active = d === date;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => pickDate(d)}
                  aria-pressed={active}
                  className={`flex min-w-[7.5rem] shrink-0 flex-col items-start rounded-xl px-3 py-2 text-left ring-1 transition ${
                    active
                      ? "bg-brand-900 text-white ring-brand-900"
                      : none
                        ? "bg-slate-50 text-slate-400 ring-slate-200"
                        : "bg-white text-brand-900 ring-slate-200 hover:bg-leaf-50 hover:ring-leaf-500/40"
                  }`}
                >
                  <span className="text-sm font-bold">{label}</span>
                  <span className={`text-xs ${active ? "text-brand-100/80" : none ? "" : "text-slate-500"}`}>
                    {sum === undefined
                      ? "\u00a0"
                      : none
                        ? t.search.noBusesLeft
                        : sum.minFarePaise !== null
                          ? fmt(t.search.fromFare, { fare: inr(sum.minFarePaise) })
                          : ""}
                  </span>
                  {sum && !none && sum.seatsLeft < 20 && (
                    <span className={`text-[11px] font-semibold ${active ? "text-amber-200" : "text-amber-700"}`}>
                      {t.search.fillingFast}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <fieldset className="min-w-0">
                <legend className={fieldLabel}>{t.search.timeLabel}</legend>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-brand-50 p-1">
                    {timeOptions.map(([value, label]) => (
                      <label
                        key={value}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-leaf-400 ${
                          timeMode === value ? "bg-brand-900 text-white shadow" : "text-brand-900 hover:bg-white"
                        }`}
                      >
                        <input
                          type="radio"
                          name="mode"
                          value={value}
                          checked={timeMode === value}
                          onChange={() => setTimeMode(value)}
                          className="sr-only"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  {timeMode !== "any" && (
                    <input
                      type="time"
                      name="time"
                      step={900}
                      required
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      aria-label={timeMode === "arrive" ? t.search.reachByAt : t.search.leaveAfterAt}
                      className="block w-32 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-base font-medium text-slate-900 shadow-sm focus:border-leaf-500 focus:outline-none focus:ring-2 focus:ring-leaf-400/40"
                    />
                  )}
                </div>
                {!compact && timeMode === "any" && <p className="mt-1.5 text-xs text-slate-500">{t.search.timeHint}</p>}
              </fieldset>

              <label
                className={`mt-3 flex max-w-md cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ring-1 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-leaf-400 ${
                  women ? "bg-rose-50 ring-rose-300" : "bg-white ring-slate-200 hover:bg-rose-50/50"
                }`}
              >
                <input
                  type="checkbox"
                  name="women"
                  value="1"
                  checked={women}
                  onChange={(e) => setWomen(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${women ? "bg-rose-500" : "bg-slate-300"}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${women ? "left-[1.375rem]" : "left-0.5"}`}
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-brand-900">♀ {t.search.womenToggle}</span>
                  {!compact && <span className="block text-xs text-slate-500">{t.search.womenHint}</span>}
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={Boolean(sameCity) || badReturn}
              className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-leaf-500 px-8 text-base font-bold text-brand-950 shadow-lg shadow-leaf-500/30 transition hover:bg-leaf-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {timeMode === "arrive" ? t.search.findMyBus : t.search.searchBuses}
            </button>
          </div>
        </>
      )}
      {sameCity && <p className="mt-2 text-sm text-red-600">{t.search.sameCity}</p>}
      {badReturn && <p className="mt-2 text-sm text-red-600">{t.search.returnBeforeDepart}</p>}
    </form>
  );
}

function PlaceOptions({ places, cities, anyPoint }: { places: Place[]; cities: Place[]; anyPoint: string }) {
  return (
    <>
      {cities.map((c) => {
        const points = places.filter((p) => p.kind === "stop" && p.city === c.city);
        if (points.length === 0) {
          return (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          );
        }
        return (
          <optgroup key={c.value} label={c.label}>
            <option value={c.value}>{fmt(anyPoint, { city: c.label })}</option>
            {points.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}
