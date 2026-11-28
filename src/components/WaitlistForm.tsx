"use client";

import { useActionState } from "react";
import { joinWaitlistAction } from "@/app/book/actions";

type Props = { scheduleId: string; serviceDate: string; from: string; to: string; phone?: string };

export function WaitlistForm(props: Props) {
  const [state, action, pending] = useActionState(joinWaitlistAction, {});
  if (state.ok) {
    return (
      <p
        className="rounded-2xl bg-leaf-50 p-4 text-sm font-semibold text-leaf-700 ring-1 ring-leaf-500/30"
        role="status"
      >
        You&rsquo;re on the list. We&rsquo;ll send an SMS and WhatsApp the moment seats open up on this bus.
      </p>
    );
  }
  return (
    <form action={action} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5">
      <input type="hidden" name="scheduleId" value={props.scheduleId} />
      <input type="hidden" name="serviceDate" value={props.serviceDate} />
      <input type="hidden" name="from" value={props.from} />
      <input type="hidden" name="to" value={props.to} />
      <h2 className="font-bold text-brand-900">This bus is full for your journey</h2>
      <p className="mt-1 text-sm text-slate-600">Leave your number and we&rsquo;ll alert you if seats free up.</p>
      <div className="mt-3 grid grid-cols-[1fr_6rem] gap-3">
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          placeholder="10-digit mobile"
          defaultValue={props.phone}
          aria-label="Mobile number"
          className="rounded-xl border border-slate-200 px-3 py-2.5 text-base shadow-sm"
        />
        <select
          name="seats"
          defaultValue="1"
          aria-label="Seats needed"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base shadow-sm"
        >
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n} seat{n > 1 ? "s" : ""}
            </option>
          ))}
        </select>
      </div>
      {state.error && <p className="mt-2 text-sm text-red-600">{state.error}</p>}
      <button
        disabled={pending}
        className="mt-3 min-h-11 w-full rounded-xl bg-brand-800 px-4 font-bold text-white disabled:opacity-50"
      >
        {pending ? "Adding…" : "Alert me"}
      </button>
    </form>
  );
}
