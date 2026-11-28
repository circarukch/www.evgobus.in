const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Weekday chips; posts `days` = 1 (Mon) … 7 (Sun). */
export function DayPicker({ selected }: { selected: number[] }) {
  return (
    <fieldset className="flex flex-wrap gap-1">
      <legend className="sr-only">Days</legend>
      {DAYS.map((d, i) => (
        <label
          key={d}
          className="flex min-h-9 cursor-pointer items-center rounded-lg bg-slate-50 px-2.5 text-xs font-semibold ring-1 ring-slate-200 has-checked:bg-brand-900 has-checked:text-white"
        >
          <input
            type="checkbox"
            name="days"
            value={i + 1}
            defaultChecked={selected.includes(i + 1)}
            className="sr-only"
          />
          {d}
        </label>
      ))}
    </fieldset>
  );
}
