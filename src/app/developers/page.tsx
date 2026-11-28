import type { Metadata } from "next";
import Link from "next/link";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Partner API",
  description: "Sell EVGO electric bus tickets on your own website or app.",
};

const Code = ({ children }: { children: string }) => (
  <pre className="mt-2 overflow-x-auto rounded-xl bg-brand-950 p-4 text-xs leading-relaxed text-slate-100">
    <code>{children}</code>
  </pre>
);

const ENDPOINTS: [string, string, string][] = [
  ["GET", "/api/v1/places", "Cities and boarding/dropping points. Use a place's value as from/to."],
  ["GET", "/api/v1/search", "Buses for from, to, date. mode=arrive&time=HH:MM finds buses that reach by that time."],
  [
    "GET",
    "/api/v1/trips/{scheduleId}/{date}",
    "Seat map, taken seats, fare and stop times. Add ?from=&to= stop codes.",
  ],
  ["POST", "/api/v1/bookings", "Book and pay from your wallet in one call. Returns the PNR and ticket link."],
  ["GET", "/api/v1/bookings", "Your latest 100 bookings. ?date= filters by travel date."],
  ["GET", "/api/v1/bookings/{pnr}", "One of your bookings."],
  ["POST", "/api/v1/bookings/{pnr}/cancel", "Cancel by the standard policy. The refund goes back to your wallet."],
  ["GET", "/api/v1/wallet", "Balance, credit limit and commission rate."],
];

export default function DevelopersPage() {
  const base = siteUrl();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-extrabold text-brand-950">Partner API</h1>
      <p className="mt-2 text-slate-700">
        Sell EVGO electric bus tickets on your own website, app or counter software. You pay from a prepaid wallet and
        earn commission on every seat. Your customer gets the EVGO e-ticket by SMS, WhatsApp and email.
      </p>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-brand-900">1. Get access</h2>
        <p className="mt-2 text-slate-700">
          Ask EVGO to open a partner account. Then log in with your registered mobile number, open your{" "}
          <Link href="/agent" className="font-semibold text-brand-800 hover:underline">
            agent dashboard
          </Link>{" "}
          and create an API key. Keep it secret: anyone with it can spend your wallet. Call the API from your server,
          never from a browser or app.
        </p>
        <Code>{`curl ${base}/api/v1/wallet \\\n  -H "Authorization: Bearer evgo_live_…"`}</Code>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-brand-900">2. Endpoints</h2>
        <p className="mt-2 text-sm text-slate-600">
          JSON in and out. Money is in paise (₹1 = 100). Times are ISO 8601 in UTC; dates and the time filter are IST.
        </p>
        <ul className="mt-3 divide-y divide-slate-200 rounded-2xl bg-white ring-1 ring-slate-900/5">
          {ENDPOINTS.map(([m, path, what]) => (
            <li key={m + path} className="grid gap-1 p-3 sm:grid-cols-[4rem_1fr]">
              <span className={`text-xs font-bold ${m === "GET" ? "text-leaf-700" : "text-brand-800"}`}>{m}</span>
              <span>
                <code className="text-sm font-semibold text-brand-950">{path}</code>
                <span className="block text-sm text-slate-600">{what}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-brand-900">3. Book a seat</h2>
        <p className="mt-2 text-slate-700">Search, pick a bus and seats, then book:</p>
        <Code>{`curl "${base}/api/v1/search?from=city:Guntur&to=city:Hyderabad&date=2026-12-10&mode=arrive&time=09:00" \\
  -H "Authorization: Bearer $EVGO_KEY"

curl -X POST ${base}/api/v1/bookings \\
  -H "Authorization: Bearer $EVGO_KEY" -H "Content-Type: application/json" \\
  -d '{
    "reference": "ORDER-1042",
    "scheduleId": "…from search…",
    "date": "2026-12-10",
    "from": "gnt-bus-stand",
    "to": "hyd-ameerpet",
    "contact": { "phone": "9876543210", "email": "rider@example.com" },
    "passengers": [{ "seat": "4A", "name": "Asha Rao", "age": 29, "gender": "F" }],
    "flexi": false
  }'`}</Code>
        <p className="mt-2 text-sm text-slate-600">
          Always send your own <code>reference</code>. If a call times out, send it again with the same reference: you
          get the first booking back instead of a second one.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-brand-900">4. Errors</h2>
        <p className="mt-2 text-slate-700">
          Errors look like <code>{`{"error":{"code":"seatTaken","message":"…"}}`}</code>. Show the message to your user.
        </p>
        <ul className="mt-2 list-disc pl-5 text-sm text-slate-700">
          <li>401: missing or revoked key</li>
          <li>400: the request is malformed (the message says which field)</li>
          <li>402 walletLow: top up your wallet</li>
          <li>404: no such bus or booking on your account</li>
          <li>409: seat taken, booking closed, trip cancelled and similar</li>
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold text-brand-900">5. Money</h2>
        <ul className="mt-2 list-disc pl-5 text-slate-700">
          <li>Each booking takes the full price from your wallet and credits your commission straight away.</li>
          <li>
            Cancellations follow the EVGO policy. The refund comes back to your wallet, less that share of commission.
          </li>
          <li>If EVGO cancels a trip, every booking is refunded in full.</li>
          <li>Your dashboard has a full statement of every movement.</li>
        </ul>
      </section>
    </div>
  );
}
