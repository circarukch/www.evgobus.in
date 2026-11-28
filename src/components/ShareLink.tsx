"use client";

import { useState } from "react";

/** Copy or share (on phones) a link. */
export function ShareLink({ url, text }: { url: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return;
      } catch {
        // Closed the share sheet: fall back to copying.
      }
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <code className="min-w-0 basis-full truncate rounded-xl sm:basis-0 sm:flex-1 bg-slate-50 px-3 py-2.5 text-sm ring-1 ring-slate-200">
        {url}
      </code>
      <button onClick={share} className="min-h-11 rounded-xl bg-brand-900 px-4 text-sm font-bold text-white">
        {copied ? "Copied" : "Share link"}
      </button>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
        target="_blank"
        rel="noreferrer"
        className="min-h-11 rounded-xl bg-leaf-700 px-4 py-2.5 text-sm font-bold text-white"
      >
        WhatsApp
      </a>
    </div>
  );
}
