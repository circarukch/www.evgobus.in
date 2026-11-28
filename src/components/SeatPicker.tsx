"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createBookingAction, type BookState } from "@/app/book/actions";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";
import type { SeatMap } from "@/lib/trips";

export type StopOption = { slug: string; name: string; city: string; time: string };

type Props = {
  scheduleId: string;
  serviceDate: string;
  seatMap: SeatMap;
  taken: string[];
  /** Gender ("F", "M", "X") of whoever holds each taken seat. */
  takenGender?: Record<string, string>;
  /** Women travelling mode: highlight seats next to women, flag seats next to men. */
  women?: boolean;
  farePaise: number;
  maxSeats: number;
  board: StopOption;
  drop: StopOption;
  boardOptions: StopOption[];
  dropOptions: StopOption[];
  bookingOpen: boolean;
  flexiPaise: number;
  /** Logged-in customer's mobile, to prefill the contact field. */
  phone?: string;
  email?: string | null;
  /** Round trip: the return date, carried through to the ticket page. */
  ret?: string;
};

const inr = (paise: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);

const input =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 shadow-sm focus:border-leaf-500 focus:outline-none focus:ring-2 focus:ring-leaf-400/40 aria-[invalid=true]:border-red-500";
const label = "block text-xs font-semibold uppercase tracking-wide text-slate-500";

/** Columns in a deck (seats plus aisle gaps), so operator layouts of any width draw correctly. */
const deckWidth = (deck: SeatMap["decks"][number]) => Math.max(1, ...deck.rows.map((r) => r.length));

export function SeatPicker(props: Props) {
  const { t: dict } = useI18n();
  const t = dict.seat;
  const router = useRouter();
  const pathname = usePathname();
  const [state, action, pending] = useActionState<BookState, FormData>(createBookingAction, {});
  const [selected, setSelected] = useState<string[]>([]);
  const [limitHit, setLimitHit] = useState(false);
  const [flexi, setFlexi] = useState(false);
  const taken = new Set(props.taken);
  const errors = state.fieldErrors ?? {};
  const genderOf = props.takenGender ?? {};

  // The seat sharing the same pair (no aisle in between), for each seat.
  const neighbour = new Map<string, string>();
  for (const deck of props.seatMap.decks) {
    for (const row of deck.rows) {
      row.forEach((seat, c) => {
        if (!seat) return;
        const next = row[c + 1];
        if (next) {
          neighbour.set(seat.code, next.code);
          neighbour.set(next.code, seat.code);
        }
      });
    }
  }
  /** Who sits next to a free seat: "F", "M"/"X", or null when the neighbour is free or there is none. */
  const besideGender = (code: string) => {
    const n = neighbour.get(code);
    return n && taken.has(n) ? (genderOf[n] ?? "X") : null;
  };

  /** Women mode: next to a woman first, then a free pair (window first), never next to a man if avoidable. */
  function pickForMe() {
    const seats = props.seatMap.decks.flatMap((d) => d.rows.flat()).filter((x) => x !== null);
    const score = (seat: (typeof seats)[number]) => {
      const beside = besideGender(seat.code);
      return (beside === "F" ? 300 : beside === null ? 200 : 0) + (seat.type === "window" ? 10 : 0);
    };
    const best = seats
      .filter((seat) => !taken.has(seat.code) && !selected.includes(seat.code))
      .sort((a, b) => score(b) - score(a))[0];
    if (best) toggle(best.code);
  }

  // After a rejected booking, reload seat availability (a seat may have just sold).
  useEffect(() => {
    if (state.error) router.refresh();
  }, [state, router]);

  function toggle(code: string) {
    setLimitHit(false);
    setSelected((cur) => {
      if (cur.includes(code)) return cur.filter((c) => c !== code);
      if (cur.length >= props.maxSeats) {
        setLimitHit(true);
        return cur;
      }
      return [...cur, code];
    });
  }

  function changeStops(from: string, to: string) {
    setSelected([]);
    // Keep the round-trip and women-mode flags when the stops change.
    const q = new URLSearchParams(window.location.search);
    q.set("from", from);
    q.set("to", to);
    router.replace(`${pathname}?${q}`, { scroll: false });
  }

  const total = selected.length * (props.farePaise + (flexi ? props.flexiPaise : 0));

  return (
    <form
      // Submitting through a transition (not form action=) keeps typed details
      // if the server rejects the booking, e.g. when a seat was just taken.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start"
    >
      <input type="hidden" name="scheduleId" value={props.scheduleId} />
      <input type="hidden" name="serviceDate" value={props.serviceDate} />
      <input type="hidden" name="from" value={props.board.slug} />
      <input type="hidden" name="to" value={props.drop.slug} />
      {props.ret && <input type="hidden" name="ret" value={props.ret} />}
      {selected.map((s) => (
        <input key={s} type="hidden" name="seat" value={s} />
      ))}

      <div className="grid gap-5">
        <section className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 min-[420px]:grid-cols-2 sm:p-5">
          <label className="block">
            <span className={label}>{t.boarding}</span>
            <select
              className={input}
              value={props.board.slug}
              onChange={(e) => changeStops(e.target.value, props.drop.slug)}
            >
              {props.boardOptions.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.time} · {s.name}, {s.city}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>{t.dropping}</span>
            <select
              className={input}
              value={props.drop.slug}
              onChange={(e) => changeStops(props.board.slug, e.target.value)}
            >
              {props.dropOptions.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.time} · {s.name}, {s.city}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section
          className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5"
          aria-labelledby="seat-heading"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="seat-heading" className="font-bold text-brand-900">
              {t.choose} <span className="font-normal text-slate-500">{fmt(t.upTo, { n: props.maxSeats })}</span>
            </h2>
            <p className="text-sm font-semibold text-brand-900">{fmt(t.perSeat, { fare: inr(props.farePaise) })}</p>
          </div>

          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            <li className="flex items-center gap-1.5">
              <span className="h-4 w-4 rounded border-2 border-brand-700 bg-white" />
              {t.available}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-4 w-4 rounded bg-leaf-500" />
              {t.selected}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-4 w-4 rounded bg-slate-200" />
              {t.booked}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-brand-800">W</span>
              {t.window}
            </li>
            <li className="flex items-center gap-1.5">
              <span className="grid h-4 w-4 place-items-center rounded bg-rose-100 text-[10px] text-rose-500">♀</span>
              {t.bookedWoman}
            </li>
            {props.women && (
              <>
                <li className="flex items-center gap-1.5">
                  <span className="h-4 w-4 rounded border-2 border-rose-400 bg-rose-50" />
                  {t.nextToWoman}
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  {t.nextToMan}
                </li>
              </>
            )}
          </ul>

          {props.women && (
            <div className="mt-3 flex flex-col gap-2 rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-rose-900">
                <span className="block font-bold">♀ {t.womenOn}</span>
                {t.womenOnBody}
              </p>
              {props.bookingOpen && (
                <button
                  type="button"
                  onClick={pickForMe}
                  className="min-h-10 shrink-0 rounded-lg bg-rose-500 px-3 text-sm font-bold text-white hover:bg-rose-600"
                >
                  {t.pickForMe}
                </button>
              )}
            </div>
          )}

          {props.seatMap.decks.map((deck) => (
            <div
              key={deck.name}
              className="mx-auto mt-4 w-full max-w-xs rounded-3xl border-2 border-slate-200 p-3 pt-2"
            >
              <div className="mb-2 flex items-center justify-between border-b border-dashed border-slate-200 pb-2 text-xs text-slate-500">
                <span>{props.seatMap.decks.length > 1 ? `${deck.name} · ${t.front}` : t.front}</span>
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6 text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-label={t.driver}
                >
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="2" />
                  <path d="M12 14v7M10 12H3M14 12h7" />
                </svg>
              </div>
              <div className="grid gap-2">
                {deck.rows.map((row, r) => (
                  <div
                    key={r}
                    className="grid gap-2"
                    style={{ gridTemplateColumns: `repeat(${deckWidth(deck)}, minmax(0, 1fr))` }}
                  >
                    {row.map((seat, c) => {
                      if (!seat) return <span key={c} aria-hidden="true" />;
                      const isTaken = taken.has(seat.code);
                      const isSel = selected.includes(seat.code);
                      const byWoman = isTaken && genderOf[seat.code] === "F";
                      const beside = !isTaken && props.women ? besideGender(seat.code) : null;
                      return (
                        <button
                          key={seat.code}
                          type="button"
                          disabled={isTaken || !props.bookingOpen}
                          aria-pressed={isSel}
                          aria-label={`${fmt(t.seatAria, { code: seat.code })}${seat.type === "window" ? t.windowAria : ""}${isTaken ? t.bookedAria : ""}${byWoman ? t.bookedWomanAria : ""}${beside === "F" ? t.nextToWomanAria : beside ? t.nextToManAria : ""}`}
                          onClick={() => toggle(seat.code)}
                          className={`relative grid aspect-square min-h-11 place-items-center rounded-lg text-xs font-bold transition ${
                            isTaken
                              ? byWoman
                                ? "cursor-not-allowed bg-rose-100 text-rose-400"
                                : "cursor-not-allowed bg-slate-200 text-slate-400"
                              : isSel
                                ? "bg-leaf-500 text-brand-950 shadow-md"
                                : beside === "F"
                                  ? "border-2 border-rose-400 bg-rose-50 text-brand-800 hover:bg-rose-100"
                                  : "border-2 border-brand-700 bg-white text-brand-800 hover:bg-brand-50"
                          }`}
                        >
                          {byWoman ? "♀" : seat.code}
                          {beside && beside !== "F" && !isSel && (
                            <span
                              className="absolute bottom-1 right-1 h-2 w-2 rounded-full bg-amber-500"
                              aria-hidden="true"
                            />
                          )}
                          {seat.type === "window" && !isTaken && (
                            <span className="absolute right-0.5 top-0 text-[9px] font-bold opacity-70">W</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {limitHit && <p className="mt-3 text-sm text-amber-700">{fmt(t.limit, { n: props.maxSeats })}</p>}
          {errors.passengers && <p className="mt-3 text-sm text-red-600">{errors.passengers}</p>}
        </section>
      </div>

      <div className="grid gap-5 lg:sticky lg:top-20">
        {selected.length > 0 && (
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5">
            <h2 className="font-bold text-brand-900">{t.passengers}</h2>
            <div className="mt-3 grid gap-4">
              {selected.map((seat, i) => (
                <fieldset key={seat} className="grid grid-cols-[1fr_5rem] gap-3 rounded-xl bg-brand-50 p-3">
                  <legend className="sr-only">{fmt(t.seatN, { code: seat })}</legend>
                  <p className="col-span-2 text-sm font-bold text-brand-900">
                    {fmt(t.seatN, { code: seat })}{" "}
                    {i === 0 && <span className="font-normal text-slate-500">{t.primary}</span>}
                  </p>
                  <label className="block">
                    <span className={label}>{t.fullName}</span>
                    <input
                      name={`name_${seat}`}
                      autoComplete={i === 0 ? "name" : "off"}
                      required
                      minLength={2}
                      maxLength={60}
                      className={input}
                      aria-invalid={Boolean(errors[`name_${seat}`])}
                    />
                    {errors[`name_${seat}`] && (
                      <span className="mt-1 block text-xs text-red-600">{errors[`name_${seat}`]}</span>
                    )}
                  </label>
                  <label className="block">
                    <span className={label}>{t.age}</span>
                    <input
                      name={`age_${seat}`}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={110}
                      required
                      className={input}
                      aria-invalid={Boolean(errors[`age_${seat}`])}
                    />
                  </label>
                  <div
                    className="col-span-2"
                    role="radiogroup"
                    aria-label={`${t.gender} · ${fmt(t.seatN, { code: seat })}`}
                  >
                    <span className={label}>{t.gender}</span>
                    <div className="mt-1 grid grid-cols-3 gap-2">
                      {[
                        ["F", t.female],
                        ["M", t.male],
                        ["X", t.other],
                      ].map(([v, l]) => (
                        <label key={v} className="cursor-pointer">
                          <input
                            type="radio"
                            name={`gender_${seat}`}
                            value={v}
                            required
                            defaultChecked={props.women && i === 0 && v === "F"}
                            className="peer sr-only"
                          />
                          <span className="block rounded-xl border border-slate-200 bg-white py-2 text-center text-sm font-semibold text-slate-700 peer-checked:border-brand-800 peer-checked:bg-brand-800 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-leaf-400">
                            {l}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </fieldset>
              ))}
            </div>

            <h2 className="mt-5 font-bold text-brand-900">{t.contact}</h2>
            <div className="mt-3 grid gap-3 min-[420px]:grid-cols-2 lg:grid-cols-1">
              <label className="block">
                <span className={label}>{t.mobile}</span>
                <input
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  required
                  placeholder={t.mobilePh}
                  defaultValue={props.phone}
                  className={input}
                  aria-invalid={Boolean(errors.phone)}
                />
                {errors.phone && <span className="mt-1 block text-xs text-red-600">{errors.phone}</span>}
              </label>
              <label className="block">
                <span className={label}>{t.email}</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  defaultValue={props.email ?? ""}
                  className={input}
                  aria-invalid={Boolean(errors.email)}
                />
                {errors.email && <span className="mt-1 block text-xs text-red-600">{errors.email}</span>}
              </label>
            </div>

            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-leaf-500/40 bg-leaf-50 p-3">
              <input
                type="checkbox"
                name="flexi"
                checked={flexi}
                onChange={(e) => setFlexi(e.target.checked)}
                className="mt-1 h-5 w-5 accent-leaf-500"
              />
              <span className="text-sm">
                <span className="font-bold text-brand-900">{fmt(t.flexiTitle, { fare: inr(props.flexiPaise) })}</span>
                <span className="block text-slate-600">{t.flexiBody}</span>
              </span>
            </label>
          </section>
        )}

        <div className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border-0 sm:pb-4 sm:shadow-sm sm:ring-1 sm:ring-slate-900/5 lg:static">
          {state.error && (
            <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {state.error}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">
                {selected.length === 0
                  ? t.noSeatsSel
                  : `${fmt(selected.length === 1 ? t.oneSeat : t.nSeats, { n: selected.length, list: selected.join(", ") })}${flexi ? " · Flexi" : ""}`}
              </p>
              <p className="text-xl font-extrabold text-brand-900">{inr(total)}</p>
            </div>
            <button
              type="submit"
              disabled={selected.length === 0 || pending || !props.bookingOpen}
              className="min-h-12 rounded-xl bg-leaf-500 px-5 text-base font-bold text-brand-950 shadow-lg shadow-leaf-500/30 transition hover:bg-leaf-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? t.holding : t.continue}
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">{t.heldNote}</p>
        </div>
      </div>
    </form>
  );
}
