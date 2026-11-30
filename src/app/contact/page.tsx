import type { Metadata } from "next";
import Link from "next/link";
import { SUPPORT_PHONE } from "@/lib/site";

export const metadata: Metadata = { title: "Contact us" };

const card =
  "flex items-center gap-4 rounded-2xl bg-white p-4 shadow-lg shadow-brand-900/10 ring-1 ring-slate-900/5 transition hover:ring-leaf-400 sm:p-5";

export default function ContactPage() {
  const tel = SUPPORT_PHONE.replace(/[^\d+]/g, "");
  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-6">
      <h1 className="text-2xl font-extrabold text-brand-900 sm:text-3xl">Contact us</h1>
      <p className="mt-1 mb-6 text-slate-600">
        Questions about a trip, a refund or a booking? Our customer care team is happy to help.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        {SUPPORT_PHONE ? (
          <>
            <a href={`tel:${tel}`} className={card}>
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800">
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Call us</span>
                <span className="block text-lg font-bold tabular-nums text-brand-900">{SUPPORT_PHONE}</span>
              </span>
            </a>
            <a
              href={`https://wa.me/${tel.replace("+", "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className={card}
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#25D366] text-white">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2m0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2m4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">WhatsApp</span>
                <span className="block text-lg font-bold text-brand-900">Chat with us</span>
              </span>
            </a>
          </>
        ) : (
          <p className="rounded-2xl bg-white p-5 text-slate-600 ring-1 ring-slate-900/5 sm:col-span-2">
            Our customer care number is coming soon.
          </p>
        )}
      </div>

      <div className="mt-6 rounded-2xl bg-brand-50 p-5 text-brand-900">
        <p className="font-bold">Have a booking already?</p>
        <p className="mt-1 text-sm text-brand-900/80">
          You can view, download or cancel your ticket yourself with your PNR and mobile number.
        </p>
        <Link
          href="/manage"
          className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-5 font-bold text-white hover:bg-brand-900"
        >
          Manage Bookings
        </Link>
      </div>
    </div>
  );
}
