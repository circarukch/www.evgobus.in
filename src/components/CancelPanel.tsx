"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { cancelBookingAction } from "@/app/booking/actions";

export function CancelPanel({
  pnr,
  token,
  policy,
  refundLabel,
}: {
  pnr: string;
  token: string;
  policy: string;
  refundLabel: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    const res = await cancelBookingAction(pnr, token);
    setMessage(res.message);
    setBusy(false);
    setConfirming(false);
    if (res.ok) router.refresh();
  }

  return (
    <div className="rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-900/5 sm:p-5 print:hidden">
      <h2 className="font-bold text-brand-900">Cancel booking</h2>
      <p className="mt-1 text-slate-600">
        {policy}. If you cancel now you get back {refundLabel}.
      </p>
      {message && (
        <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-brand-900" role="status">
          {message}
        </p>
      )}
      {confirming ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={cancel}
            disabled={busy}
            className="min-h-11 rounded-xl bg-red-600 px-4 font-bold text-white disabled:opacity-50"
          >
            {busy ? "Cancelling…" : "Yes, cancel all seats"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            className="min-h-11 rounded-xl px-4 font-semibold text-slate-700 ring-1 ring-slate-300"
          >
            Keep my booking
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="mt-3 min-h-11 rounded-xl px-4 font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50"
        >
          Cancel this booking
        </button>
      )}
    </div>
  );
}
