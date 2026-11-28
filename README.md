# EVGO Bus · www.evgobus.in

Online ticketing for EVGO's electric intercity buses. Starts with Guntur ⇄ Hyderabad
(via Vijayawada, Kodad and Suryapet, with a charging halt at EVGO Station @Jaggaiahpet).

Built mobile-first so it works on phones, foldables, tablets and desktops, and in Safari,
Chrome, Edge, Firefox, Comet and other Chromium browsers. Search uses a plain HTML form, so
it works even before JavaScript loads.

Demo (sample data, test payments): https://wwwevgobusin.vercel.app

## What's here

| Area                                                                                                                                 | Status  |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| Data model: stops, routes, segment fares, seat layouts, buses, schedules, dated trips, bookings, payments                            | ✅      |
| Guntur ⇄ Hyderabad seed data (**sample** timings and fares)                                                                          | ✅      |
| Home page with **Reach by** (arrive-by) and **Leave on** search                                                                      | ✅      |
| Results with best-match ranking, buffer time, charging-halt info, seats left, date strip                                             | ✅      |
| Seat selection, 10-minute seat hold, Razorpay payment (test mode until keys are set), QR e-ticket, manage and cancel with refunds    | ✅      |
| Phone OTP login and My trips, tickets by SMS/WhatsApp/email (MSG91), Flexi and date change, fares on the date strip, waitlist alerts | ✅      |
| Telugu and Hindi                                                                                                                     | Step 2c |
| Admin and operator panel, partner API                                                                                                | Step 3  |
| Device testing and launch                                                                                                            | Step 4  |

## How "Reach by" works

The customer gives a destination (a city or an exact dropping point) and the time they
need to be there. We look at every scheduled departure that day and the evening before,
keep the ones that arrive at that point on or before the deadline (within 12 hours), and
rank them latest-arrival first, so the top result wastes the least of their time. Each
card shows how much buffer it leaves.

Seats are sold per segment (`fromSeq`/`toSeq`), so a seat sold Guntur → Vijayawada can be
sold again Vijayawada → Hyderabad.

## Stack

- Next.js 16 (App Router, server components), React 19, Tailwind CSS 4
- PostgreSQL with Prisma 7 (`@prisma/adapter-pg`)
- Planned hosting: Vercel plus a managed Postgres (Neon, Supabase or Vercel Postgres)
- Planned payments: Razorpay

All times are IST (Asia/Kolkata). Money is stored in paise.

## Run locally

```bash
cp .env.example .env          # point DATABASE_URL at a Postgres database
npm install
npm run db:migrate            # create tables
npm run db:seed               # load Guntur ⇄ Hyderabad sample data
npm run dev                   # http://localhost:3000
```

Checks: `npm run lint`, `npm run typecheck`, `npm run build`, and `npm run check:race` (fires 8 simultaneous holds on one seat; exactly one must win).

## Languages

Strings live in `src/i18n/en.ts`, `te.ts` and `hi.ts`; TypeScript makes sure all three have the same keys. The Telugu and Hindi text was machine-drafted and needs a native speaker's review before launch. Stop and city names come from the database and stay in English for now.

## Messages and login

SMS, WhatsApp and email go through MSG91 (`src/lib/notify/msg91.ts`). Any other provider can replace it by implementing the small `Provider` interface in `src/lib/notify/provider.ts`. Without `MSG91_AUTH_KEY`, messages are only written to the server log and to the `NotificationLog` table. `OTP_TEST_MODE=true` then shows login codes on screen. Set `AUTH_SECRET` in production.

## Payments

Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` (see `.env.example`), and point a Razorpay webhook for `payment.captured` and `order.paid` at `/api/payments/webhook`. Without keys, `PAYMENTS_TEST_MODE=true` confirms bookings without taking money. Test mode can never be on while keys are set.

Refund policy (in `src/lib/booking.ts`): 90% back 24 hours or more before departure, 50% between 6 and 24 hours, none within 6 hours.

## Replacing the sample data

`prisma/seed.ts` holds the stops, timings and fares. Edit them to match the live timetable
and fare chart and re-run `npm run db:seed` (it is safe to re-run). From step 3 the admin
panel will manage this instead.

## Demo on Vercel (test mode, dummy data)

1. Go to https://vercel.com/new and import `circarukch/www.evgobus.in`.
2. Before clicking Deploy, add these environment variables:
   - `AUTH_SECRET`: any long random string
   - `PAYMENTS_TEST_MODE` = `true` (no money moves; leave Razorpay keys empty)
   - `OTP_TEST_MODE` = `true` (login code is shown on screen while no SMS provider is set)
   - `SEED_DEMO` = `true` (loads the sample Guntur ⇄ Hyderabad timetable)
3. In the project, open **Storage → Create Database → Neon (Postgres)** and connect it to all environments. This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
4. Redeploy. The `vercel-build` script runs migrations, seeds when `SEED_DEMO=true`, and builds. Every branch push gets its own preview URL.

For going live, remove the three test flags, set `SITE_URL=https://www.evgobus.in`, and add the Razorpay and MSG91 keys.

## Languages

The site is English only for launch. Telugu and Hindi dictionaries (`src/i18n/te.ts`, `hi.ts`, machine-drafted, need native review) are kept in the code; add them to `ENABLED_LOCALES` in `src/i18n/index.ts` to bring back the language switcher.

## Admin and operator dashboard (`/admin`)

Staff log in at `/login` with their mobile number, like customers. Put the first admin's number in `ADMIN_PHONES` (comma separated); that number becomes an admin at its next login. Admins add operators and conductors under **Staff**.

| Area | Admin | Operator |
| --- | --- | --- |
| Overview: today's sales, next 7 days' load, buses still to assign | ✓ | ✓ |
| Trips by date: assign a bus, cancel a trip (full refunds and messages to every passenger), put back on sale | ✓ | ✓ |
| Bookings: search by PNR, phone, name or email; passenger list per trip; resend ticket; cancel by policy or with a full refund | ✓ | ✓ |
| Schedules: add departures, days of the week, end dates, pause or resume | ✓ | ✓ |
| Buses: add, take off road | ✓ | ✓ |
| Reports by date range, with bookings and passenger CSV downloads | ✓ | ✓ |
| Routes and fares: timetable, boarding and dropping points, fare chart, ₹/km recalculation, new stops and routes | ✓ | |
| Staff roles and the audit log of every staff action | ✓ | |

## Travel agents and partner API

- **Agents** (admin → Agents & API): each agent has a prepaid wallet, a commission rate on seat fares and an optional credit limit. Admins top up wallets and see a full statement.
- Agents log in with their mobile number, book through the normal site and choose **Pay from wallet**. Their dashboard at `/agent` shows balance, bookings, commission and the statement.
- Cancellations of wallet bookings refund to the wallet, less the matching share of commission. Trips cancelled by EVGO refund in full.
- **Partner API** (`/api/v1`, guide at `/developers`): agents create API keys in their dashboard (stored hashed, shown once). Search (including arrive-by), seat maps, book and pay from wallet in one call with an idempotent `reference`, fetch and cancel bookings, check the wallet.

## Conductor boarding (`/conductor`)

Give a crew member the conductor role under Admin → Staff. On their phone they log in, pick the trip and see the passenger list grouped by boarding point, with a boarded count. **Scan ticket QR** uses the phone camera where the browser can read QR codes (Chrome on Android, recent Safari); otherwise they type the PNR. The scan checks the ticket's secret link, the date and the bus, and warns about wrong-bus, cancelled or already-boarded tickets. Passengers can also be ticked by hand, and the trip marked departed.

## EVGO Miles (`/rewards`)

- Customers earn 1 mile per ₹10 of fare paid in money, credited when the ticket is confirmed. Tiers by trips in the last 12 months: Green (everyone, 1×), Silver (6+, 1.25×), Gold (15+, 1.5× and no date-change fee).
- 1 mile = ₹1. Logged-in customers can use miles on a held booking for up to 20% of the seat fares.
- Cancelling takes back the miles a trip earned and returns spent miles in the same share as the refund. Cash refunds cover only the part paid in money. Holds that lapse return their miles.
- Referral links (`/r/CODE`): when a new customer's first trip is confirmed, both get 100 miles.
- Agent bookings don't earn miles; agents earn commission instead.

## Passes (`/passes`, admin → Passes)

- **Commuter** ride packs (sample: 10 rides in 30 days for ₹5,499; 20 in 60 days for ₹9,999). Each ride covers one seat's fare. They start when paid.
- **Student** (₹199, 20% off one seat per booking, ages 16–30) and **Senior** (free, 25% off, 60+) passes. They need staff to check an ID number in the admin queue first. Rejected passes are refunded.
- Customers buy passes online (Razorpay, or instantly in test mode) and use them on a held booking with **Use pass**. A booking fully covered by a pass and miles confirms with no payment.
- Cancelling gives the commuter ride back when a refund is due. The pass discount isn't paid out as money.
- Admins create pass types (rides or discount %, price, validity, optional route, age limits) and take them off sale. Sample passes come from the seed.
