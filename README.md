# EVGO Bus · www.evgobus.in

Online ticketing for EVGO's electric intercity buses. Starts with Guntur ⇄ Hyderabad
(via Vijayawada, Kodad and Suryapet, with a charging halt at EVGO Station @Jaggaiahpet).

Built mobile-first so it works on phones, foldables, tablets and desktops, and in Safari,
Chrome, Edge, Firefox, Comet and other Chromium browsers. Search uses a plain HTML form, so
it works even before JavaScript loads.

## What's here

| Area | Status |
| --- | --- |
| Data model: stops, routes, segment fares, seat layouts, buses, schedules, dated trips, bookings, payments | ✅ |
| Guntur ⇄ Hyderabad seed data (**sample** timings and fares) | ✅ |
| Home page with **Reach by** (arrive-by) and **Leave on** search | ✅ |
| Results with best-match ranking, buffer time, charging-halt info, seats left, date strip | ✅ |
| Seat selection, Razorpay payment, e-ticket with QR, cancel and reschedule | Step 2 |
| Admin and operator panel, partner API | Step 3 |
| Device testing and launch | Step 4 |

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

Checks: `npm run lint`, `npm run typecheck`, `npm run build`.

## Replacing the sample data

`prisma/seed.ts` holds the stops, timings and fares. Edit them to match the live timetable
and fare chart and re-run `npm run db:seed` (it is safe to re-run). From step 3 the admin
panel will manage this instead.
