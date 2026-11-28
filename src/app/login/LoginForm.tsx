"use client";

import { useActionState } from "react";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";
import { loginAction, type LoginState } from "./actions";

const input =
  "mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 shadow-sm focus:border-leaf-500 focus:outline-none focus:ring-2 focus:ring-leaf-400/40";

export function LoginForm({ next }: { next: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, { step: "phone" });

  return (
    <form
      action={action}
      className="grid gap-4 rounded-3xl bg-white p-5 shadow-lg shadow-brand-900/10 ring-1 ring-slate-900/5"
    >
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="step" value={state.step} />
      {state.step === "phone" ? (
        <>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.seat.mobile}</span>
            <div className="mt-1 flex items-stretch overflow-hidden rounded-xl border border-slate-200 shadow-sm focus-within:border-leaf-500 focus-within:ring-2 focus-within:ring-leaf-400/40">
              <span className="grid place-items-center bg-brand-50 px-3 text-base font-semibold text-brand-900">
                +91
              </span>
              <input
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                autoFocus
                placeholder={t.seat.mobilePh}
                className="w-full px-3 py-2.5 text-base outline-none"
                defaultValue={state.phone}
              />
            </div>
          </label>
        </>
      ) : (
        <>
          <input type="hidden" name="phone" value={state.phone} />
          <p className="text-sm text-slate-600">{fmt(t.login.sent, { phone: `+91 ${state.phone}` })}</p>
          {state.testCode && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {t.login.testCode} <span className="font-mono font-bold">{state.testCode}</span>
            </p>
          )}
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.login.code}</span>
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              className={`${input} text-center font-mono text-2xl tracking-[0.5em]`}
            />
          </label>
        </>
      )}
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="min-h-12 rounded-xl bg-brand-800 px-5 font-bold text-white transition hover:bg-brand-900 disabled:opacity-50"
      >
        {pending ? t.login.wait : state.step === "phone" ? t.login.send : t.login.login}
      </button>
      {state.step === "code" && (
        <button
          name="resend"
          value="1"
          formNoValidate
          disabled={pending}
          className="text-sm font-semibold text-brand-800 hover:underline"
        >
          {t.login.resend}
        </button>
      )}
    </form>
  );
}
