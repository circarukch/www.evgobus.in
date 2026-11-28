import Link from "next/link";
import { BoltIcon } from "@/components/Logo";
import { SearchForm } from "@/components/SearchForm";
import { listPlaces } from "@/lib/search";
import { addDays, istDateString } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Home() {
  const places = await listPlaces();
  const today = istDateString();
  const tomorrow = addDays(today, 1);

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-teal-brand pb-28 pt-8 text-white sm:pb-32 sm:pt-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-leaf-400/30 blur-3xl"
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-leaf-400 ring-1 ring-white/15">
            <BoltIcon className="h-3.5 w-3.5" /> 100% electric intercity buses
          </p>
          <h1 className="mt-4 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Tell us when you need to arrive. <span className="text-leaf-400">We&rsquo;ll find the bus.</span>
          </h1>
          <p className="mt-3 max-w-xl text-base text-brand-100/80 sm:text-lg">
            Quiet, zero-emission EVGO coaches between Guntur, Vijayawada and Hyderabad.
          </p>
        </div>
      </section>

      <section className="relative mx-auto -mt-24 max-w-4xl px-4 sm:px-6">
        <SearchForm
          places={places}
          minDate={today}
          initial={{ from: "city:Guntur", to: "city:Hyderabad", date: tomorrow, mode: "arrive", time: "09:00" }}
        />
      </section>

      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6">
        <h2 className="text-lg font-bold text-brand-900">Popular routes</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            ["city:Guntur", "city:Hyderabad", "Guntur → Hyderabad"],
            ["city:Hyderabad", "city:Guntur", "Hyderabad → Guntur"],
            ["city:Vijayawada", "city:Hyderabad", "Vijayawada → Hyderabad"],
            ["city:Hyderabad", "city:Vijayawada", "Hyderabad → Vijayawada"],
          ].map(([from, to, label]) => (
            <Link
              key={label}
              href={`/search?${new URLSearchParams({ from, to, date: tomorrow, mode: "depart" })}`}
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-900 shadow-sm ring-1 ring-slate-900/5 transition hover:bg-leaf-50 hover:ring-leaf-500/40"
            >
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-10 grid max-w-6xl gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {[
          [
            "Reach on time",
            "Search by the time you need to arrive. We show the bus that gets you there with a sensible buffer.",
          ],
          [
            "Every seat, one screen",
            "Pick seats, add passengers and pay without page hopping. Built for one-hand use on phones.",
          ],
          [
            "Charging halts, not dhabas",
            "Our coaches charge at EVGO Stations, with clean lounges and washrooms on the way.",
          ],
          ["Zero tailpipe emissions", "Every trip is fully electric. We show you the CO₂ you saved on your ticket."],
        ].map(([title, body]) => (
          <div key={title} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-900/5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-leaf-50 text-leaf-700">
              <BoltIcon className="h-5 w-5" />
            </span>
            <h3 className="mt-3 font-bold text-brand-900">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{body}</p>
          </div>
        ))}
      </section>
    </>
  );
}
