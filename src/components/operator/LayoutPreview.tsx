import type { SeatMap } from "@/lib/trips";

/** Small drawing of a seat map. Pass onToggle to let people click seats in or out. */
export function LayoutPreview({
  map,
  removed,
  onToggle,
  compact = false,
}: {
  map: SeatMap;
  removed?: Set<string>;
  onToggle?: (deck: number, row: number, col: number) => void;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-wrap justify-center gap-3 ${compact ? "" : "sm:justify-start"}`}>
      {map.decks.map((deck, d) => {
        const width = Math.max(1, ...deck.rows.map((r) => r.length));
        return (
          <div key={d} className={`rounded-2xl border-2 border-slate-200 bg-white ${compact ? "p-1.5" : "p-2.5"}`}>
            <p className="mb-1.5 flex justify-between border-b border-dashed border-slate-200 pb-1 text-[10px] font-semibold uppercase text-slate-500">
              <span>{deck.name}</span>
              <span aria-hidden="true">{d === 0 ? "◉ front" : "front"}</span>
            </p>
            <div
              className="grid gap-1"
              style={{ gridTemplateColumns: `repeat(${width}, ${compact ? "1.1rem" : "2.25rem"})` }}
            >
              {deck.rows.flatMap((row, r) =>
                Array.from({ length: width }, (_, c) => {
                  const seat = row[c] ?? null;
                  const key = `${d}-${r}-${c}`;
                  const off = seat && removed?.has(key);
                  const tall = seat?.type === "sleeper";
                  const cls = `grid place-items-center rounded-md font-bold ${compact ? "text-[0px]" : "text-[10px]"} ${
                    tall ? (compact ? "h-6" : "h-14") : compact ? "h-[1.1rem]" : "h-9"
                  } ${
                    !seat
                      ? onToggle
                        ? "border border-dashed border-slate-200 text-slate-300"
                        : ""
                      : off
                        ? "border border-dashed border-red-300 text-red-300 line-through"
                        : "bg-brand-50 text-brand-900 ring-1 ring-brand-700/40"
                  }`;
                  const label = seat ? seat.code : "";
                  return onToggle && seat ? (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onToggle(d, r, c)}
                      className={cls}
                      aria-pressed={!off}
                      aria-label={`Seat ${seat.code}${off ? " (removed)" : ""}`}
                    >
                      {label}
                    </button>
                  ) : (
                    <span key={key} className={cls} aria-hidden={!seat}>
                      {label}
                    </span>
                  );
                }),
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
