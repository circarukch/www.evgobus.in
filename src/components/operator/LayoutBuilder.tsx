"use client";

import { useMemo, useState } from "react";
import { btn, input, label } from "@/components/admin/ui";
import { LayoutPreview } from "@/components/operator/LayoutPreview";
import { DEFAULT_SPEC, MAX_SEATS, buildLayout, type LayoutKind, type LayoutSpec } from "@/lib/layouts";
import type { SeatMap } from "@/lib/trips";

const KINDS: { value: LayoutKind; text: string }[] = [
  { value: "seater", text: "Seater" },
  { value: "sleeper", text: "Sleeper (2 decks)" },
  { value: "seater-sleeper", text: "Seater + sleeper" },
];

function Num({
  name,
  value,
  min,
  max,
  onChange,
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className={label}>
      {name}
      <span className="flex items-center gap-1">
        <button
          type="button"
          className="size-10 rounded-xl bg-white text-lg font-bold ring-1 ring-slate-300"
          onClick={() => onChange(Math.max(min, value - 1))}
          aria-label={`Fewer: ${name}`}
        >
          −
        </button>
        <input
          className={`${input} w-14 text-center tabular-nums`}
          value={value}
          inputMode="numeric"
          onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isInteger(n)) onChange(Math.min(max, Math.max(min, n)));
          }}
          aria-label={name}
        />
        <button
          type="button"
          className="size-10 rounded-xl bg-white text-lg font-bold ring-1 ring-slate-300"
          onClick={() => onChange(Math.min(max, value + 1))}
          aria-label={`More: ${name}`}
        >
          +
        </button>
      </span>
    </label>
  );
}

/** Draw a bus seat layout: pick a shape, then tap seats to remove (door, toilet, luggage). */
export function LayoutBuilder({ action }: { action: (form: FormData) => void }) {
  const [spec, setSpec] = useState<LayoutSpec>(DEFAULT_SPEC);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const set = (patch: Partial<LayoutSpec>) => {
    setSpec((s) => ({ ...s, ...patch }));
    setRemoved(new Set());
  };
  const map = useMemo(() => buildLayout(spec), [spec]);
  const final: SeatMap = useMemo(
    () => ({
      decks: map.decks.map((deck, d) => ({
        name: deck.name,
        rows: deck.rows.map((row, r) => row.map((seat, c) => (removed.has(`${d}-${r}-${c}`) ? null : seat))),
      })),
    }),
    [map, removed],
  );
  const seats = final.decks.reduce((n, d) => n + d.rows.flat().filter(Boolean).length, 0);
  const seater = spec.kind !== "sleeper";
  const sleeper = spec.kind !== "seater";
  const toggle = (d: number, r: number, c: number) =>
    setRemoved((prev) => {
      const next = new Set(prev);
      const k = `${d}-${r}-${c}`;
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  return (
    <form action={action} className="grid gap-5 lg:grid-cols-[22rem_1fr] lg:items-start">
      <div className="grid gap-4">
        <label className={label}>
          Layout name
          <input name="name" required className={input} placeholder="e.g. 2+2 seater, 41 seats" />
        </label>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-xs font-semibold text-slate-600">Bus type</legend>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                onClick={() => set({ kind: k.value })}
                aria-pressed={spec.kind === k.value}
                className={`min-h-10 rounded-lg px-1 text-xs font-bold ${
                  spec.kind === k.value ? "bg-white text-brand-900 shadow-sm" : "text-slate-600"
                }`}
              >
                {k.text}
              </button>
            ))}
          </div>
        </fieldset>
        {seater && (
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="col-span-2 text-xs font-bold uppercase tracking-wide text-slate-500">Seats</p>
            <Num name="Rows" value={spec.rows} min={2} max={20} onChange={(rows) => set({ rows })} />
            <span />
            <Num name="Left of aisle" value={spec.left} min={1} max={3} onChange={(left) => set({ left })} />
            <Num name="Right of aisle" value={spec.right} min={0} max={3} onChange={(right) => set({ right })} />
            <label className="col-span-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={spec.backBench}
                onChange={(e) => set({ backBench: e.target.checked })}
                className="size-5"
              />
              Full back bench (seat in the aisle on the last row)
            </label>
          </div>
        )}
        {sleeper && (
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="col-span-2 text-xs font-bold uppercase tracking-wide text-slate-500">Sleeper berths</p>
            <Num
              name="Berth rows"
              value={spec.berthRows}
              min={2}
              max={12}
              onChange={(berthRows) => set({ berthRows })}
            />
            <span />
            <Num
              name="Left berths"
              value={spec.berthLeft}
              min={1}
              max={2}
              onChange={(berthLeft) => set({ berthLeft })}
            />
            <Num
              name="Right berths"
              value={spec.berthRight}
              min={0}
              max={2}
              onChange={(berthRight) => set({ berthRight })}
            />
          </div>
        )}
        <input type="hidden" name="map" value={JSON.stringify(final)} />
        <p className={`text-sm font-semibold ${seats > MAX_SEATS ? "text-red-700" : "text-brand-900"}`}>
          {seats} seats{seats > MAX_SEATS ? ` · up to ${MAX_SEATS} allowed` : ""}
        </p>
        <button className={`${btn} w-full sm:w-fit`} disabled={seats < 4 || seats > MAX_SEATS}>
          Save layout
        </button>
      </div>
      <div className="min-w-0 overflow-x-auto rounded-2xl bg-white p-4 ring-1 ring-slate-900/5">
        <p className="mb-3 text-sm text-slate-600">
          Tap a seat to remove it (for a door, toilet or luggage space). Tap again to bring it back. Window seats are
          numbered A and the last letter in each row.
        </p>
        <LayoutPreview map={map} removed={removed} onToggle={toggle} />
      </div>
    </form>
  );
}
