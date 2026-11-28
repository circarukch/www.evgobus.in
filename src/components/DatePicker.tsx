"use client";

import { useEffect, useId, useRef, useState } from "react";

type Props = {
  /** Form field name; the value is submitted as YYYY-MM-DD. */
  name: string;
  label: string;
  value: string;
  /** Earliest pickable date (YYYY-MM-DD). */
  min: string;
  /** Today's date in IST, highlighted in the grid. */
  today: string;
  onChange: (date: string) => void;
  /** Short words shown after the date, e.g. { [today]: "Today" }. */
  hints?: Record<string, string>;
  /** Which edge the calendar lines up with; "right" for a field on the right half. */
  align?: "left" | "right";
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const asDate = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthStart = (s: string) => `${s.slice(0, 7)}-01`;
function shiftMonth(first: string, n: number) {
  const d = asDate(first);
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
}
const fmtDayMonth = (s: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(asDate(s));
const fmtMonth = (first: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(asDate(first));
const fmtAria = (s: string) =>
  new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(asDate(s));

/**
 * A tap-anywhere date field with a month calendar (weeks start Monday).
 * Past dates are greyed out, today is ringed and the chosen date is a filled
 * circle. The value is posted through a hidden input, so the plain GET form
 * keeps working.
 */
export function DatePicker({ name, label, value, min, today, onChange, hints = {}, align = "left" }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(monthStart(value || min));
  const wrap = useRef<HTMLDivElement>(null);
  const id = useId();

  // Close on outside tap or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (!open) setMonth(monthStart(value || min));
    setOpen(!open);
  }

  const first = asDate(month);
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month.slice(0, 8)}${String(i + 1).padStart(2, "0")}`),
  ];
  const canGoBack = month > monthStart(min);

  return (
    <div ref={wrap} className="relative">
      <input type="hidden" name={name} value={value} />
      <span id={`${id}-label`} className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${id}-label ${id}-value`}
        className={`mt-1 flex w-full items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left shadow-sm transition focus:outline-none focus:ring-2 focus:ring-leaf-400/40 ${
          open ? "border-leaf-500 ring-2 ring-leaf-400/40" : "border-slate-200 hover:border-leaf-500"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0 text-brand-800"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
          <path d="M3 9.5h18M8 2.5v4M16 2.5v4" strokeLinecap="round" />
          <path
            d="M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17h.01M12 17h.01"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
        <span id={`${id}-value`} className="min-w-0 truncate text-base font-bold text-slate-900">
          {value ? fmtDayMonth(value) : "—"}
          {value && <span className="hidden min-[480px]:inline">, {value.slice(0, 4)}</span>}
          {hints[value] && (
            <span className="ml-1.5 hidden text-xs font-medium text-slate-500 min-[480px]:inline">
              ({hints[value]})
            </span>
          )}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={`absolute ${align === "right" ? "right-0" : "left-0"} top-full z-40 mt-2 w-[min(21rem,calc(100vw-2.5rem))] rounded-2xl bg-white p-3 shadow-2xl shadow-brand-900/20 ring-1 ring-slate-900/10`}
        >
          <div className="mb-1 flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setMonth(shiftMonth(month, -1))}
              disabled={!canGoBack}
              aria-label="Previous month"
              className="grid h-10 w-10 place-items-center rounded-full text-brand-900 hover:bg-brand-50 disabled:text-slate-300 disabled:hover:bg-transparent"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M19 12H5m6-6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <p className="text-base font-bold text-brand-900" aria-live="polite">
              {fmtMonth(month)}
            </p>
            <button
              type="button"
              onClick={() => setMonth(shiftMonth(month, 1))}
              aria-label="Next month"
              className="grid h-10 w-10 place-items-center rounded-full text-brand-900 hover:bg-brand-50"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <div className="grid grid-cols-7 border-b border-slate-100 pb-1 text-center text-xs font-semibold text-slate-500">
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-y-1 text-center">
            {cells.map((d, i) => {
              if (!d) return <span key={`b${i}`} aria-hidden="true" />;
              const past = d < min;
              const selected = d === value;
              const isToday = d === today;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={past}
                  aria-pressed={selected}
                  aria-label={`${fmtAria(d)}${isToday ? ", today" : ""}`}
                  onClick={() => {
                    onChange(d);
                    setOpen(false);
                  }}
                  className={`mx-auto grid h-10 w-10 place-items-center rounded-full text-sm tabular-nums transition ${
                    selected
                      ? "bg-brand-900 font-bold text-white shadow"
                      : past
                        ? "cursor-default text-slate-300"
                        : isToday
                          ? "font-bold text-brand-900 ring-2 ring-leaf-500 hover:bg-leaf-50"
                          : "font-medium text-slate-800 hover:bg-leaf-50"
                  }`}
                >
                  {Number(d.slice(8))}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
