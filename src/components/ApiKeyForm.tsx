"use client";

import { useActionState, useState } from "react";
import { createKeyAction, type KeyState } from "@/app/agent/actions";

export function ApiKeyForm() {
  const [state, action, pending] = useActionState<KeyState, FormData>(createKeyAction, {});
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-3">
      <form action={action} className="flex gap-2">
        <input
          name="name"
          placeholder="Key name, e.g. Booking website"
          aria-label="Key name"
          className="min-h-10 w-full rounded-xl border-0 bg-white px-3 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-700"
        />
        <button
          disabled={pending}
          className="min-h-10 shrink-0 rounded-xl bg-brand-900 px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          New key
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {state.error}
        </p>
      )}
      {state.key && (
        <div role="status" className="rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
          <p className="font-semibold text-amber-900">Copy this key now. It won&apos;t be shown again.</p>
          <code className="mt-2 block break-all rounded-lg bg-white p-2 font-mono text-xs">{state.key}</code>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(state.key!).then(() => setCopied(true))}
            className="mt-2 text-sm font-semibold text-brand-800 hover:underline"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
    </div>
  );
}
