"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  /** Form field name; the value is submitted as HH:MM (24-hour). */
  name: string;
  /** Accessible name, e.g. "Reach by". */
  label: string;
  value: string;
  onChange: (time: string) => void;
  /** Open straight away, e.g. right after the customer picks Reach by. */
  openOnMount?: boolean;
};

const ROWS: [string, number[]][] = [
  ["Night", [0, 1, 2, 3, 4, 5]],
  ["Morning", [6, 7, 8, 9, 10, 11]],
  ["Afternoon", [12, 13, 14, 15, 16, 17]],
  ["Evening", [18, 19, 20, 21, 22, 23]],
];
const MINUTES = ["00", "15", "30", "45"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A tap-friendly 24-hour time picker: one tap for the hour (grouped into
 * Night / Morning / Afternoon / Evening), one tap for the minutes. Posts
 * HH:MM through a hidden input so the plain GET form keeps working.
 */
export function TimePicker({ name, label, value, onChange, openOnMount = false }: Props) {
  const [open, setOpen] = useState(openOnMount);
  const wrap = useRef<HTMLDivElement>(null);
  const [hh, mm] = (value || "09:00").split(":");
  const hour = Number(hh);
  const minute = MINUTES.includes(mm) ? mm : "00";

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

  return (
    <div ref={wrap} className="relative">
      <input type="hidden" name={name} value={`${pad(hour)}:${minute}`} />
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label} ${pad(hour)}:${minute}`}
        className={`flex min-h-10 items-center gap-2 rounded-xl border bg-white px-3 py-1.5 shadow-sm transition focus:outline-none focus:ring-2 focus:ring-leaf-400/40 ${
          open ? "border-leaf-500 ring-2 ring-leaf-400/40" : "border-slate-200 hover:border-leaf-500"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-brand-800"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-base font-bold tabular-nums text-slate-900">
          {pad(hour)}:{minute}
        </span>
        <span className="text-xs font-semibold text-slate-400">hrs</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute left-0 top-full z-40 mt-2 w-[min(21rem,calc(100vw-2.5rem))] rounded-2xl bg-white p-3 shadow-2xl shadow-brand-900/20 ring-1 ring-slate-900/10"
        >
          <p className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Hour (24-hour)</p>
          <div className="mt-1.5 grid gap-1.5">
            {ROWS.map(([part, hours]) => (
              <div key={part}>
                <p className="px-1 text-[11px] font-medium text-slate-400">{part}</p>
                <div className="grid grid-cols-6 gap-1.5">
                  {hours.map((h) => {
                    const on = h === hour;
                    return (
                      <button
                        key={h}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${pad(h)}:${minute}`}
                        onClick={() => onChange(`${pad(h)}:${minute}`)}
                        className={`h-10 rounded-lg text-sm font-semibold tabular-nums transition ${
                          on ? "bg-brand-900 text-white shadow" : "bg-slate-50 text-slate-800 hover:bg-leaf-50"
                        }`}
                      >
                        {pad(h)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Minutes</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {MINUTES.map((m) => {
              const on = m === minute;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${pad(hour)}:${m}`}
                  onClick={() => {
                    onChange(`${pad(hour)}:${m}`);
                    setOpen(false);
                  }}
                  className={`h-10 rounded-lg text-sm font-semibold tabular-nums transition ${
                    on ? "bg-brand-900 text-white shadow" : "bg-slate-50 text-slate-800 hover:bg-leaf-50"
                  }`}
                >
                  :{m}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-3 h-11 w-full rounded-xl bg-leaf-500 text-sm font-bold text-brand-950 hover:bg-leaf-400"
          >
            Done · {pad(hour)}:{minute}
          </button>
        </div>
      )}
    </div>
  );
}
