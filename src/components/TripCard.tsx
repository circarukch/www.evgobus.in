import Link from "next/link";
import type { TripOption } from "@/lib/search";
import { formatPaise } from "@/lib/money";
import { formatDuration, formatTime, istDateString } from "@/lib/time";

function bufferText(minutes: number) {
  if (minutes <= 0) return "Arrives right on time";
  return `${formatDuration(minutes)} before your deadline`;
}

export function TripCard({ trip, best }: { trip: TripOption; best: boolean }) {
  const soldOut = trip.seatsLeft === 0;
  const unavailable = soldOut || trip.cancelled;
  const nextDay = istDateString(trip.drop.at) !== istDateString(trip.board.at);

  return (
    <article
      className={`rounded-2xl bg-white p-4 shadow-sm ring-1 transition sm:p-5 ${
        best ? "ring-2 ring-leaf-500" : "ring-slate-900/5"
      } ${unavailable ? "opacity-60" : ""}`}
    >
      {(trip.tags.length > 0 || trip.bufferMinutes !== null) && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
          {trip.tags.map((t) => (
            <span
              key={t}
              className={`rounded-full px-2.5 py-1 ${t === "Best match" ? "bg-leaf-500 text-brand-950" : "bg-brand-50 text-brand-800"}`}
            >
              {t}
            </span>
          ))}
          {trip.bufferMinutes !== null && <span className="text-leaf-700">{bufferText(trip.bufferMinutes)}</span>}
        </div>
      )}

      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 sm:gap-4">
        <div className="min-w-0">
          <p className="whitespace-nowrap text-lg font-extrabold tabular-nums text-brand-900 min-[360px]:text-xl sm:text-2xl">
            {formatTime(trip.board.at)}
          </p>
          <p className="truncate text-sm font-semibold text-slate-800">{trip.board.name}</p>
          <p className="truncate text-xs text-slate-500">{trip.board.city}</p>
        </div>
        <div className="flex flex-col items-center pt-2 text-xs text-slate-500">
          <span className="font-semibold">{formatDuration(trip.durationMinutes)}</span>
          <span className="my-1 h-px w-10 bg-slate-300 sm:w-20" aria-hidden="true" />
          <span>Electric</span>
        </div>
        <div className="min-w-0 text-right">
          <p className="whitespace-nowrap text-lg font-extrabold tabular-nums text-brand-900 min-[360px]:text-xl sm:text-2xl">
            {formatTime(trip.drop.at)}
            {nextDay && <sup className="ml-0.5 text-xs font-bold text-leaf-700">+1</sup>}
          </p>
          <p className="truncate text-sm font-semibold text-slate-800">{trip.drop.name}</p>
          <p className="truncate text-xs text-slate-500">{trip.drop.city}</p>
        </div>
      </div>

      {trip.hubs.length > 0 && (
        <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
          Includes a {trip.hubs.map((h) => `${h.haltMinutes} min break at ${h.name}`).join(" and ")} while the bus
          charges.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div>
          {trip.farePaise !== null && (
            <p className="text-lg font-extrabold text-brand-900">{formatPaise(trip.farePaise)}</p>
          )}
          <p
            className={`text-xs font-semibold ${trip.seatsLeft <= 5 && !unavailable ? "text-amber-600" : "text-slate-500"}`}
          >
            {trip.cancelled ? "Cancelled" : soldOut ? "Sold out" : `${trip.seatsLeft} of ${trip.seatCount} seats left`}
          </p>
        </div>
        {trip.cancelled ? (
          <span className="inline-flex min-h-11 items-center rounded-xl bg-slate-200 px-5 text-sm font-bold text-slate-500">
            Unavailable
          </span>
        ) : soldOut ? (
          <Link
            href={`/book/${trip.scheduleId}/${trip.serviceDate}?${new URLSearchParams({ from: trip.board.slug, to: trip.drop.slug })}`}
            className="inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-bold text-brand-800 ring-1 ring-brand-800/40 hover:bg-brand-50"
          >
            Alert me if seats open
          </Link>
        ) : (
          <Link
            href={`/book/${trip.scheduleId}/${trip.serviceDate}?${new URLSearchParams({ from: trip.board.slug, to: trip.drop.slug })}`}
            className="inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-5 text-sm font-bold text-white transition hover:bg-brand-900"
          >
            Select seats
          </Link>
        )}
      </div>
    </article>
  );
}
