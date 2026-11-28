"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { startPayment, verifyPayment } from "@/app/booking/actions";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => {
  open(): void;
  on(ev: string, cb: (r: unknown) => void): void;
};

declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

function loadCheckout(): Promise<RazorpayCtor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Razorpay unavailable")));
    s.onerror = () => reject(new Error("Couldn't load the payment window. Check your connection."));
    document.body.appendChild(s);
  });
}

export function PayPanel({
  pnr,
  token,
  amountLabel,
  holdExpiresAt,
  testMode,
}: {
  pnr: string;
  token: string;
  amountLabel: string;
  holdExpiresAt: string;
  testMode: boolean;
}) {
  const { t: dict } = useI18n();
  const t = dict.pay;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(() => Math.max(0, Date.parse(holdExpiresAt) - Date.now()));

  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Date.parse(holdExpiresAt) - Date.now())), 1000);
    return () => clearInterval(id);
  }, [holdExpiresAt]);

  const expired = left === 0;
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await startPayment(pnr, token);
      if (res.kind === "error") {
        setError(res.message);
        router.refresh();
        return;
      }
      if (res.kind === "confirmed") {
        router.refresh();
        return;
      }
      const Razorpay = await loadCheckout();
      const rzp = new Razorpay({
        key: res.keyId,
        order_id: res.orderId,
        amount: res.amount,
        currency: "INR",
        name: "EVGO Bus",
        description: `Ticket ${res.pnr}`,
        prefill: { name: res.name, contact: `+91${res.phone}`, email: res.email ?? undefined },
        theme: { color: "#0670b4" },
        handler: async (r: RazorpayResponse) => {
          const v = await verifyPayment(pnr, token, r);
          if (!v.ok) setError(v.message ?? "Payment could not be verified.");
          router.refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", () => setError(t.failed));
      rzp.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5 sm:p-5">
      <p
        className={`text-sm font-semibold ${expired ? "text-red-600" : mm < 2 ? "text-amber-700" : "text-leaf-700"}`}
        aria-live="polite"
      >
        {expired ? t.holdExpired : fmt(t.heldFor, { time: `${mm}:${String(ss).padStart(2, "0")}` })}
      </p>
      {testMode && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t.testMode}</p>}
      {error && (
        <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={pay}
        disabled={busy || expired}
        className="mt-3 min-h-12 w-full rounded-xl bg-leaf-500 px-5 text-base font-bold text-brand-950 shadow-lg shadow-leaf-500/30 transition hover:bg-leaf-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy
          ? t.opening
          : testMode
            ? fmt(t.confirmTest, { amount: amountLabel })
            : fmt(t.pay, { amount: amountLabel })}
      </button>
      <p className="mt-2 text-center text-xs text-slate-500">{t.methods}</p>
    </div>
  );
}
