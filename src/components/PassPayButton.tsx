"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { payPassAction, verifyPassPaymentAction } from "@/app/passes/actions";

type Ctor = new (opts: Record<string, unknown>) => { open(): void; on(ev: string, cb: () => void): void };

function loadCheckout(): Promise<Ctor> {
  const w = window as unknown as { Razorpay?: Ctor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Payment window unavailable")));
    s.onerror = () => reject(new Error("Couldn't load the payment window. Check your connection."));
    document.body.appendChild(s);
  });
}

export function PassPayButton({ passId, label, testMode }: { passId: string; label: string; testMode: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await payPassAction(passId);
      if (res.kind === "error") return setError(res.message);
      if (res.kind === "done") return router.refresh();
      const Razorpay = await loadCheckout();
      const rzp = new Razorpay({
        key: res.keyId,
        order_id: res.orderId,
        amount: res.amount,
        currency: "INR",
        name: "EVGO Bus",
        description: res.name,
        theme: { color: "#0670b4" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          const v = await verifyPassPaymentAction(passId, r);
          if (!v.ok) setError("We couldn't verify this payment. If money was taken, it will be refunded.");
          router.refresh();
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", () => setError("Payment failed. Please try again."));
      rzp.open();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        onClick={pay}
        disabled={busy}
        className="min-h-11 rounded-xl bg-leaf-500 px-4 font-bold text-brand-950 hover:bg-leaf-400 disabled:opacity-50"
      >
        {testMode ? `${label} (test, no money moves)` : label}
      </button>
      {error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
