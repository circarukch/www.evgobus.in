"use client";

import { useState } from "react";
import { fmt } from "@/i18n/fmt";
import { useI18n } from "@/i18n/client";
import type { Place, SearchMode } from "@/lib/search";

type Props = {
  places: Place[];
  minDate: string;
  initial: {
    from: string;
    to: string;
    date: string;
    mode: SearchMode;
    time: string;
  };
  compact?: boolean;
};

const fieldLabel = "block text-xs font-semibold uppercase tracking-wide text-slate-500";
const fieldInput =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base font-medium text-slate-900 shadow-sm transition focus:border-leaf-500 focus:outline-none focus:ring-2 focus:ring-leaf-400/40";

/**
 * A plain GET form, so search works even before JavaScript loads (or on old
 * browsers). JavaScript only adds the mode toggle and the swap button.
 */
export function SearchForm({ places, minDate, initial, compact = false }: Props) {
  const { t } = useI18n();
  const [mode, setMode] = useState<SearchMode>(initial.mode);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [time, setTime] = useState(initial.time || (initial.mode === "arrive" ? "09:00" : ""));

  const cities = places.filter((p) => p.kind === "city");
  const sameCity =
    from && to && places.find((p) => p.value === from)?.city === places.find((p) => p.value === to)?.city;

  function swap() {
    setFrom(to);
    setTo(from);
  }

  function pickMode(next: SearchMode) {
    setMode(next);
    if (next === "arrive" && !time) setTime("09:00");
  }

  return (
    <form
      action="/search"
      method="get"
      className="rounded-3xl bg-white p-4 shadow-xl shadow-brand-900/10 ring-1 ring-slate-900/5 sm:p-6"
    >
      <input type="hidden" name="mode" value={mode} />

      <div
        role="radiogroup"
        aria-label={t.search.modeLabel}
        className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-brand-50 p-1"
      >
        {(
          [
            ["arrive", t.search.reachBy, t.search.reachByHint],
            ["depart", t.search.leaveOn, t.search.leaveOnHint],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => pickMode(value)}
            className={`rounded-xl px-3 py-2 text-left transition ${
              mode === value ? "bg-brand-900 text-white shadow" : "text-brand-900 hover:bg-white"
            }`}
          >
            <span className="block text-sm font-bold">{label}</span>
            {!compact && (
              <span className={`block text-xs ${mode === value ? "text-brand-100/80" : "text-slate-500"}`}>{hint}</span>
            )}
          </button>
        ))}
      </div>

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

      <div className="mt-3 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-[1fr_1fr_auto]">
        <label className="block">
          <span className={fieldLabel}>{mode === "arrive" ? t.search.reachOn : t.search.travelDate}</span>
          <input type="date" name="date" required min={minDate} defaultValue={initial.date} className={fieldInput} />
        </label>
        <label className="block">
          <span className={fieldLabel}>{mode === "arrive" ? t.search.reachBy : t.search.leaveAfter}</span>
          <input
            type="time"
            name="time"
            step={900}
            required={mode === "arrive"}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={fieldInput}
          />
        </label>
        <button
          type="submit"
          disabled={Boolean(sameCity)}
          className="col-span-full mt-1 inline-flex min-h-12 items-center justify-center rounded-xl bg-leaf-500 px-6 text-base font-bold text-brand-950 shadow-lg shadow-leaf-500/30 transition hover:bg-leaf-400 disabled:cursor-not-allowed disabled:opacity-50 md:col-span-1 md:self-end"
        >
          {mode === "arrive" ? t.search.findMyBus : t.search.searchBuses}
        </button>
      </div>
      {sameCity && <p className="mt-2 text-sm text-red-600">{t.search.sameCity}</p>}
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
