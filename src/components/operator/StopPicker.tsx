"use client";

import { useState } from "react";
import { input, label } from "@/components/admin/ui";

export type StopOption = { id: string; name: string; city: string; landmark: string | null };

/** Pick an existing pickup/drop point, or type a new one. Field names start with `prefix`. */
export function StopPicker({
  prefix,
  title,
  stops,
  defaultNew = false,
}: {
  prefix: string;
  title: string;
  stops: StopOption[];
  defaultNew?: boolean;
}) {
  const [value, setValue] = useState(defaultNew || stops.length === 0 ? "new" : "");
  const cities = [...new Set(stops.map((s) => s.city))].sort();
  return (
    <fieldset className="grid gap-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <legend className="px-1 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</legend>
      <label className={label}>
        Point
        <select
          name={`${prefix}StopId`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={input}
          required
        >
          <option value="" disabled>
            Choose a point…
          </option>
          <option value="new">+ New point (type below)</option>
          {cities.map((c) => (
            <optgroup key={c} label={c}>
              {stops
                .filter((s) => s.city === c)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.landmark ? ` · ${s.landmark}` : ""}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      {value === "new" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className={label}>
            Point name
            <input name={`${prefix}Name`} required className={input} placeholder="e.g. RTC Bus Stand" />
          </label>
          <label className={label}>
            City or town
            <input name={`${prefix}City`} required list="evgo-cities" className={input} placeholder="e.g. Vijayawada" />
          </label>
          <label className={label}>
            Landmark (shown on tickets)
            <input name={`${prefix}Landmark`} className={input} placeholder="e.g. Opp. Platform 4" />
          </label>
          <label className={label}>
            Address (optional)
            <input name={`${prefix}Address`} className={input} />
          </label>
          <datalist id="evgo-cities">
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      )}
    </fieldset>
  );
}
