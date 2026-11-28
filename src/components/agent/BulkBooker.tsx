"use client";

import { useActionState, useMemo, useState } from "react";
import { bulkBookAction, type BulkState } from "@/app/agent/bulk/actions";
import { btn, btnGhost, input, label } from "@/components/admin/ui";
import type { SeatMap } from "@/lib/trips";

type Row = { seat: string; name: string; age: string; gender: "F" | "M" | "X" | "" };

type Props = {
  scheduleId: string;
  serviceDate: string;
  from: string;
  to: string;
  seatMap: SeatMap;
  taken: string[];
  farePaise: number;
  commissionBps: number;
  availablePaise: number;
  maxSeats: number;
};

const inr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: paise % 100 ? 2 : 0 })}`;

function parseGender(v: string): Row["gender"] {
  const s = v.trim().toLowerCase();
  if (/^(f|female|w|woman|girl|mrs|ms|miss)$/.test(s)) return "F";
  if (/^(m|male|man|boy|mr)$/.test(s)) return "M";
  return s ? "X" : "";
}

/** Lines like "Ravi Kumar, 34, M" or pasted from Excel (tab separated). */
function parseList(text: string) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^name\b/i.test(l))
    .map((l) => {
      const parts = l.split(/\t|,|;/).map((p) => p.trim());
      const age = parts.find((p, i) => i > 0 && /^\d{1,3}$/.test(p)) ?? "";
      const g = parts.find((p, i) => i > 0 && parseGender(p) && !/^\d+$/.test(p)) ?? "";
      return { name: parts[0] ?? "", age, gender: parseGender(g) };
    });
}

export function BulkBooker(p: Props) {
  const [state, action, pending] = useActionState<BulkState, FormData>(bulkBookAction, {});
  const taken = useMemo(() => new Set(p.taken), [p.taken]);
  const order = useMemo(
    () =>
      p.seatMap.decks
        .flatMap((d) => d.rows.flat())
        .filter((s): s is NonNullable<typeof s> => s !== null)
        .map((s) => s.code),
    [p.seatMap],
  );
  const free = order.filter((c) => !taken.has(c));
  const limit = Math.min(p.maxSeats, free.length);
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState(10);
  const [paste, setPaste] = useState("");
  const selected = new Set(rows.map((r) => r.seat));

  const nextFree = (n: number, have: Set<string>) => free.filter((c) => !have.has(c)).slice(0, n);

  function toggle(code: string) {
    if (selected.has(code)) setRows(rows.filter((r) => r.seat !== code));
    else if (rows.length < limit) setRows([...rows, { seat: code, name: "", age: "", gender: "" }]);
  }

  function autoPick() {
    const n = Math.max(0, Math.min(count, limit) - rows.length);
    const add = nextFree(n, selected).map((seat) => ({ seat, name: "", age: "", gender: "" as const }));
    setRows([...rows, ...add].slice(0, Math.min(count, limit)));
  }

  function fillFromList() {
    const people = parseList(paste).slice(0, limit);
    if (!people.length) return;
    let next = [...rows];
    if (next.length < people.length) {
      const extra = nextFree(people.length - next.length, new Set(next.map((r) => r.seat)));
      next = [...next, ...extra.map((seat) => ({ seat, name: "", age: "", gender: "" as const }))];
    }
    next = next.map((r, i) => (people[i] ? { ...r, ...people[i] } : r));
    setRows(next);
    setPaste("");
  }

  const update = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = p.farePaise * rows.length;
  const commission = Math.floor((total * p.commissionBps) / 10_000);
  const net = total - commission;
  const short = net > p.availablePaise;

  return (
    <form action={action} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
      <input type="hidden" name="scheduleId" value={p.scheduleId} />
      <input type="hidden" name="serviceDate" value={p.serviceDate} />
      <input type="hidden" name="from" value={p.from} />
      <input type="hidden" name="to" value={p.to} />
      <input
        type="hidden"
        name="passengers"
        value={JSON.stringify(rows.map((r) => ({ seat: r.seat, name: r.name, age: r.age, gender: r.gender })))}
      />

      <div className="grid gap-5">
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5">
          <h2 className="font-bold text-brand-950">1. Seats</h2>
          <p className="mt-1 text-sm text-slate-600">
            {free.length} seats free. Tap seats, or let us pick seats next to each other.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className={label}>
              How many seats?
              <input
                type="number"
                min={1}
                max={limit}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(limit, Number(e.target.value) || 1)))}
                className={`${input} w-24 tabular-nums`}
              />
            </label>
            <button type="button" onClick={autoPick} className={btnGhost}>
              Pick seats for me
            </button>
            {rows.length > 0 && (
              <button
                type="button"
                onClick={() => setRows([])}
                className="min-h-10 px-2 text-sm font-semibold text-red-700"
              >
                Clear
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-4">
            {p.seatMap.decks.map((deck) => {
              const width = Math.max(1, ...deck.rows.map((r) => r.length));
              return (
                <div key={deck.name} className="rounded-3xl border-2 border-slate-200 p-2.5">
                  <p className="mb-2 border-b border-dashed border-slate-200 pb-1 text-center text-xs text-slate-500">
                    {deck.name} · front
                  </p>
                  <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${width}, 2.5rem)` }}>
                    {deck.rows.flatMap((row, r) =>
                      Array.from({ length: width }, (_, c) => {
                        const seat = row[c] ?? null;
                        if (!seat) return <span key={`${r}-${c}`} aria-hidden="true" />;
                        const isTaken = taken.has(seat.code);
                        const isSel = selected.has(seat.code);
                        return (
                          <button
                            key={seat.code}
                            type="button"
                            disabled={isTaken}
                            onClick={() => toggle(seat.code)}
                            aria-pressed={isSel}
                            aria-label={`Seat ${seat.code}${isTaken ? ", booked" : ""}`}
                            className={`grid place-items-center rounded-lg text-[11px] font-bold ${
                              seat.type === "sleeper" ? "h-16" : "h-10"
                            } ${
                              isTaken
                                ? "cursor-not-allowed bg-slate-200 text-slate-400"
                                : isSel
                                  ? "bg-leaf-500 text-brand-950 shadow"
                                  : "border-2 border-brand-700 bg-white text-brand-800 hover:bg-brand-50"
                            }`}
                          >
                            {seat.code}
                          </button>
                        );
                      }),
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5">
          <h2 className="font-bold text-brand-950">2. Passengers</h2>
          <div className="mt-2 rounded-xl bg-brand-50 p-3">
            <p className="text-sm font-semibold text-brand-900">Paste a list (from Excel, WhatsApp or email)</p>
            <p className="mt-2 text-xs text-slate-600">
              One passenger per line: <b>Name, Age, Gender</b>. Seats are picked automatically if you haven&apos;t
              chosen enough.
            </p>
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={5}
              className={`${input} mt-2 py-2 font-mono`}
              placeholder={"Ravi Kumar, 34, M\nLakshmi P, 29, F\nArjun Rao, 41, M"}
            />
            <button type="button" onClick={fillFromList} className={`${btnGhost} mt-2`} disabled={!paste.trim()}>
              Fill passengers
            </button>
          </div>

          {rows.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">Pick seats above, or paste a list.</p>
          ) : (
            <ol className="mt-3 grid gap-2">
              {rows.map((r, i) => (
                <li
                  key={r.seat}
                  className={`grid grid-cols-[3rem_1fr] gap-2 rounded-xl p-2 ring-1 sm:grid-cols-[3rem_minmax(0,1fr)_5rem_8rem_auto] sm:items-center ${
                    state.rowErrors?.[i] ? "bg-red-50 ring-red-200" : "bg-slate-50 ring-slate-200"
                  }`}
                >
                  <span className="grid h-10 place-items-center rounded-lg bg-leaf-500 text-xs font-bold text-brand-950">
                    {r.seat}
                  </span>
                  <input
                    value={r.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    placeholder={`Passenger ${i + 1} name`}
                    aria-label={`Seat ${r.seat} passenger name`}
                    className={input}
                  />
                  <input
                    value={r.age}
                    onChange={(e) => update(i, { age: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                    placeholder="Age"
                    inputMode="numeric"
                    aria-label={`Seat ${r.seat} age`}
                    className={`${input} col-start-2 sm:col-start-auto`}
                  />
                  <select
                    value={r.gender}
                    onChange={(e) => update(i, { gender: e.target.value as Row["gender"] })}
                    aria-label={`Seat ${r.seat} gender`}
                    className={`${input} col-start-2 sm:col-start-auto`}
                  >
                    <option value="">Gender</option>
                    <option value="F">Female</option>
                    <option value="M">Male</option>
                    <option value="X">Other</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    className="col-start-2 justify-self-start text-xs font-semibold text-red-700 sm:col-start-auto"
                  >
                    Remove
                  </button>
                  {state.rowErrors?.[i] && <p className="col-span-full text-xs text-red-700">{state.rowErrors[i]}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <aside className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5 xl:sticky xl:top-24">
        <h2 className="font-bold text-brand-950">3. Contact and pay</h2>
        <label className={label}>
          Group or company name (optional)
          <input name="groupName" className={input} placeholder="e.g. Infosys offsite" />
        </label>
        <label className={label}>
          Group contact mobile (gets the ticket)
          <input name="phone" required inputMode="tel" autoComplete="off" className={input} />
        </label>
        <label className={label}>
          Email (optional)
          <input name="email" type="email" className={input} />
        </label>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-xl bg-slate-50 p-3 text-sm tabular-nums">
          <dt>
            {rows.length} × {inr(p.farePaise)}
          </dt>
          <dd className="text-right font-semibold">{inr(total)}</dd>
          <dt>Your commission ({p.commissionBps / 100}%)</dt>
          <dd className="text-right text-leaf-700">−{inr(commission)}</dd>
          <dt className="font-bold text-brand-950">From your wallet</dt>
          <dd className="text-right font-extrabold text-brand-950">{inr(net)}</dd>
          <dt className="text-xs text-slate-500">Available</dt>
          <dd className={`text-right text-xs ${short ? "font-bold text-red-700" : "text-slate-500"}`}>
            {inr(p.availablePaise)}
          </dd>
        </dl>
        {short && <p className="text-sm font-semibold text-red-700">Not enough in your wallet. Top up first.</p>}
        {state.error && (
          <p
            role="alert"
            className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800 ring-1 ring-red-200"
          >
            {state.error}
          </p>
        )}
        <button className={btn} disabled={pending || rows.length === 0 || short}>
          {pending ? "Booking…" : `Book ${rows.length || ""} seat${rows.length === 1 ? "" : "s"} and pay from wallet`}
        </button>
        <p className="text-xs text-slate-500">
          One ticket (PNR) for the whole group, sent to the contact by SMS, WhatsApp and email.
        </p>
      </aside>
    </form>
  );
}
