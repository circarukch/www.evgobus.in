"use client";

import { useActionState } from "react";
import { useI18n } from "@/i18n/client";
import { findBookingAction } from "./actions";

const input =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 shadow-sm focus:border-leaf-500 focus:outline-none focus:ring-2 focus:ring-leaf-400/40";

export function ManageForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState(findBookingAction, {});
  return (
    <form
      action={action}
      className="grid gap-4 rounded-3xl bg-white p-5 shadow-lg shadow-brand-900/10 ring-1 ring-slate-900/5"
    >
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.manage.pnr}</span>
        <input
          name="pnr"
          required
          autoCapitalize="characters"
          autoComplete="off"
          placeholder="EVxxxxxx"
          maxLength={8}
          className={`${input} font-mono uppercase tracking-wider`}
        />
      </label>
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.seat.mobile}</span>
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          required
          placeholder={t.seat.mobilePh}
          className={input}
        />
      </label>
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="min-h-12 rounded-xl bg-brand-800 px-5 font-bold text-white transition hover:bg-brand-900 disabled:opacity-50"
      >
        {pending ? t.manage.looking : t.booking.findMine}
      </button>
    </form>
  );
}
