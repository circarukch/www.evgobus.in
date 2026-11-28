"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { scanAction } from "@/app/conductor/actions";
import type { ScanResult } from "@/lib/boarding";

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => Detector;
  }
}

/**
 * Scan the ticket QR with the phone camera where the browser can read QR
 * codes (Chrome on Android, recent Safari), or type the PNR.
 */
export function ScanPanel({ tripId }: { tripId: string }) {
  const [state, action, pending] = useActionState<ScanResult | null, FormData>(scanAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<"off" | "on" | "unsupported" | "denied">("off");
  const last = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  useEffect(() => {
    if (camera !== "on") return;
    let stream: MediaStream | null = null;
    let stopped = false;
    const detector = new window.BarcodeDetector!({ formats: ["qr_code"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      } catch {
        setCamera("denied");
        return;
      }
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      while (!stopped) {
        try {
          const codes = await detector.detect(video);
          const value = codes[0]?.rawValue;
          // Ignore the same code for a few seconds so one ticket isn't submitted repeatedly.
          if (value && (value !== last.current.value || Date.now() - last.current.at > 4000)) {
            last.current = { value, at: Date.now() };
            inputRef.current!.value = value;
            formRef.current!.requestSubmit();
            navigator.vibrate?.(80);
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 300));
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera]);

  const startCamera = () => setCamera(window.BarcodeDetector ? "on" : "unsupported");

  return (
    <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-900/5">
      {camera === "on" ? (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover sm:aspect-video" />
          <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-leaf-400/80" />
          <button
            type="button"
            onClick={() => setCamera("off")}
            className="absolute right-2 top-2 rounded-lg bg-white/90 px-3 py-1.5 text-sm font-bold text-brand-950"
          >
            Stop camera
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={startCamera}
          className="min-h-14 rounded-xl bg-brand-900 px-4 text-base font-bold text-white hover:bg-brand-950"
        >
          Scan ticket QR
        </button>
      )}
      {camera === "unsupported" && (
        <p className="text-sm text-amber-800">This browser can&apos;t read QR codes. Type the PNR below instead.</p>
      )}
      {camera === "denied" && (
        <p className="text-sm text-amber-800">Camera blocked. Allow camera access for this site, or type the PNR.</p>
      )}

      <form ref={formRef} action={action} className="flex gap-2">
        <input type="hidden" name="tripId" value={tripId} />
        <input
          ref={inputRef}
          name="ticket"
          required
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="PNR, e.g. EVAB12CD"
          aria-label="PNR or ticket link"
          className="min-h-12 w-full rounded-xl border-0 bg-white px-3 font-mono text-base uppercase ring-1 placeholder:font-sans placeholder:normal-case ring-slate-300 focus:ring-2 focus:ring-brand-700"
        />
        <button
          disabled={pending}
          className="min-h-12 shrink-0 rounded-xl bg-leaf-700 px-4 font-bold text-white disabled:opacity-50"
        >
          Board
        </button>
      </form>

      {state && (
        <div
          role={state.ok ? "status" : "alert"}
          className={`rounded-xl p-4 text-base font-semibold ${
            state.ok
              ? state.already
                ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                : "bg-leaf-50 text-leaf-700 ring-2 ring-leaf-400"
              : "bg-red-50 text-red-800 ring-2 ring-red-300"
          }`}
        >
          {state.ok ? (
            <>
              <p className="text-lg">
                {state.already ? "Already boarded" : "Boarded"} · {state.pnr}
              </p>
              <p className="mt-1 text-sm">
                Seats {state.seats.join(", ")} · {state.names.join(", ")} · from {state.board}
              </p>
            </>
          ) : (
            <p>{state.message}</p>
          )}
        </div>
      )}
    </div>
  );
}
