/**
 * Seeds the Guntur <-> Hyderabad corridor.
 *
 * SAMPLE DATA: stop list, timings and fares below are placeholders shaped like
 * the real service. Replace them with EVGO's live timetable and fare chart
 * (or load them from the admin panel once it exists). Re-running this script
 * is safe: it upserts by stable codes.
 */
import "dotenv/config";
import { databaseUrl } from "../scripts/db-url.mjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl() }),
});

type StopSeed = {
  slug: string;
  name: string;
  city: string;
  landmark?: string;
  isEvgoHub?: boolean;
};

const STOPS: StopSeed[] = [
  { slug: "gnt-bus-stand", name: "Guntur Bus Stand", city: "Guntur", landmark: "NTR Bus Station" },
  { slug: "gnt-lodge-centre", name: "Lodge Centre", city: "Guntur", landmark: "Near Lodge Centre flyover" },
  { slug: "vja-benz-circle", name: "Benz Circle", city: "Vijayawada", landmark: "Opp. Benz Circle bus bay" },
  { slug: "vja-pnbs", name: "Pandit Nehru Bus Station", city: "Vijayawada", landmark: "PNBS, Platform side gate" },
  { slug: "evgo-jaggaiahpet", name: "EVGO Station @Jaggaiahpet", city: "Jaggaiahpet", isEvgoHub: true },
  { slug: "kodad", name: "Kodad Bus Stand", city: "Kodad" },
  { slug: "suryapet", name: "Suryapet New Bus Stand", city: "Suryapet" },
  { slug: "hyd-lb-nagar", name: "LB Nagar", city: "Hyderabad", landmark: "LB Nagar metro station" },
  { slug: "hyd-dilsukhnagar", name: "Dilsukhnagar", city: "Hyderabad", landmark: "Dilsukhnagar bus stop" },
  { slug: "hyd-mgbs", name: "MGBS", city: "Hyderabad", landmark: "Mahatma Gandhi Bus Station" },
  { slug: "hyd-ameerpet", name: "Ameerpet", city: "Hyderabad", landmark: "Ameerpet metro, Gate 3" },
  { slug: "hyd-miyapur", name: "Miyapur", city: "Hyderabad", landmark: "Miyapur X Roads" },
];

/** Guntur -> Hyderabad. offset = minutes after leaving the first stop. */
const OUTBOUND: { slug: string; offset: number; km: number; halt?: number; board: boolean; drop: boolean }[] = [
  { slug: "gnt-bus-stand", offset: 0, km: 0, board: true, drop: false },
  { slug: "gnt-lodge-centre", offset: 10, km: 3, board: true, drop: false },
  { slug: "vja-benz-circle", offset: 55, km: 35, board: true, drop: true },
  { slug: "vja-pnbs", offset: 70, km: 40, board: true, drop: true },
  { slug: "evgo-jaggaiahpet", offset: 140, km: 115, halt: 25, board: false, drop: false },
  { slug: "kodad", offset: 195, km: 150, board: true, drop: true },
  { slug: "suryapet", offset: 240, km: 190, board: true, drop: true },
  { slug: "hyd-lb-nagar", offset: 365, km: 300, board: false, drop: true },
  { slug: "hyd-dilsukhnagar", offset: 375, km: 304, board: false, drop: true },
  { slug: "hyd-mgbs", offset: 390, km: 311, board: false, drop: true },
  { slug: "hyd-ameerpet", offset: 415, km: 322, board: false, drop: true },
  { slug: "hyd-miyapur", offset: 440, km: 335, board: false, drop: true },
];

/** Departure times from the first stop, IST. */
const OUTBOUND_TIMES = ["05:30", "07:00", "09:30", "12:00", "15:00", "18:30", "21:30", "23:00"];
const INBOUND_TIMES = ["05:00", "06:30", "09:00", "11:30", "14:30", "18:00", "21:00", "22:30"];

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Placeholder fare: about ₹2.2/km, minimum ₹150, rounded to ₹10. In paise. */
const fareFor = (km: number) => Math.max(150, Math.round((km * 2.2) / 10) * 10) * 100;

/** A 2+2 EV coach, 10 rows, 40 seats. Window seats are A and D. */
function seater40() {
  const rows = [];
  for (let r = 1; r <= 10; r++) {
    rows.push([
      { code: `${r}A`, type: "window", class: "STANDARD" },
      { code: `${r}B`, type: "aisle", class: "STANDARD" },
      null,
      { code: `${r}C`, type: "aisle", class: "STANDARD" },
      { code: `${r}D`, type: "window", class: "STANDARD" },
    ]);
  }
  return { decks: [{ name: "Main", rows }] };
}

async function main() {
  const stopIds = new Map<string, string>();
  for (const s of STOPS) {
    const row = await db.stop.upsert({
      where: { slug: s.slug },
      update: { name: s.name, city: s.city, landmark: s.landmark ?? null, isEvgoHub: s.isEvgoHub ?? false },
      create: { ...s, isEvgoHub: s.isEvgoHub ?? false },
    });
    stopIds.set(s.slug, row.id);
  }

  const layout =
    (await db.seatLayout.findFirst({ where: { name: "EV Coach 2+2 · 40 seats" } })) ??
    (await db.seatLayout.create({
      data: { name: "EV Coach 2+2 · 40 seats", map: seater40(), seatCount: 40 },
    }));

  for (const [regNo, name] of [
    ["AP39EV0001", "EVGO 01"],
    ["AP39EV0002", "EVGO 02"],
    ["AP39EV0003", "EVGO 03"],
    ["AP39EV0004", "EVGO 04"],
  ]) {
    await db.bus.upsert({
      where: { regNo },
      update: {},
      create: {
        regNo,
        name,
        layoutId: layout.id,
        amenities: ["AC", "USB charging", "Reading light", "Water bottle", "Live tracking"],
        batteryKwh: 422,
        rangeKm: 400,
      },
    });
  }

  const total = OUTBOUND[OUTBOUND.length - 1];
  const inbound = [...OUTBOUND].reverse().map((s) => ({
    slug: s.slug,
    // Mirror the timings. An outbound offset is the arrival time, so at a
    // charging hub the mirrored arrival is earlier by the halt.
    offset: total.offset - s.offset - (s.halt ?? 0),
    km: total.km - s.km,
    halt: s.halt,
    board: s.drop,
    drop: s.board,
  }));
  inbound.forEach((s) => {
    // Hyderabad points are boarding-only and Guntur points drop-only on the way back.
    const city = STOPS.find((x) => x.slug === s.slug)!.city;
    if (city === "Hyderabad") {
      s.board = true;
      s.drop = false;
    }
    if (city === "Guntur") {
      s.board = false;
      s.drop = true;
    }
  });

  const corridors = [
    {
      code: "GNT-HYD",
      name: "Guntur → Hyderabad",
      origin: "Guntur",
      dest: "Hyderabad",
      stops: OUTBOUND,
      times: OUTBOUND_TIMES,
    },
    {
      code: "HYD-GNT",
      name: "Hyderabad → Guntur",
      origin: "Hyderabad",
      dest: "Guntur",
      stops: inbound,
      times: INBOUND_TIMES,
    },
  ];

  for (const c of corridors) {
    const route = await db.route.upsert({
      where: { code: c.code },
      update: { name: c.name, originCity: c.origin, destCity: c.dest, distanceKm: total.km },
      create: { code: c.code, name: c.name, originCity: c.origin, destCity: c.dest, distanceKm: total.km },
    });

    await db.routeStop.deleteMany({ where: { routeId: route.id } });
    await db.routeStop.createMany({
      data: c.stops.map((s, i) => ({
        routeId: route.id,
        stopId: stopIds.get(s.slug)!,
        sequence: i + 1,
        offsetMinutes: s.offset,
        haltMinutes: s.halt ?? 0,
        distanceKm: s.km,
        canBoard: s.board,
        canDrop: s.drop,
      })),
    });

    await db.fare.deleteMany({ where: { routeId: route.id } });
    const fares = [];
    for (let i = 0; i < c.stops.length; i++) {
      for (let j = i + 1; j < c.stops.length; j++) {
        const a = c.stops[i];
        const b = c.stops[j];
        if (!a.board || !b.drop) continue;
        fares.push({
          routeId: route.id,
          fromStopId: stopIds.get(a.slug)!,
          toStopId: stopIds.get(b.slug)!,
          amountPaise: fareFor(Math.abs(b.km - a.km)),
        });
      }
    }
    await db.fare.createMany({ data: fares });

    // Schedules have no natural key, so replace those that have no trips yet.
    await db.schedule.deleteMany({ where: { routeId: route.id, trips: { none: {} } } });
    const existing = await db.schedule.findMany({ where: { routeId: route.id } });
    for (const t of c.times) {
      const departMinutes = toMinutes(t);
      if (existing.some((s) => s.departMinutes === departMinutes)) continue;
      await db.schedule.create({
        data: {
          routeId: route.id,
          layoutId: layout.id,
          departMinutes,
          daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
          validFrom: new Date("2026-01-01T00:00:00Z"),
          label: `${c.origin} ${t}`,
        },
      });
    }
    console.log(`Seeded ${c.code}: ${c.stops.length} stops, ${fares.length} fares, ${c.times.length} departures`);
  }
}

/** SAMPLE passes. Prices and rules are placeholders; change them in Admin > Passes. */
async function seedPasses() {
  const products = [
    {
      code: "COMMUTER-10",
      name: "Commuter 10",
      kind: "COMMUTER" as const,
      description: "10 one-way rides between Guntur and Hyderabad in 30 days. About 25% cheaper than single tickets.",
      pricePaise: 5499_00,
      validDays: 30,
      rides: 10,
    },
    {
      code: "COMMUTER-20",
      name: "Commuter 20",
      kind: "COMMUTER" as const,
      description: "20 one-way rides in 60 days, for weekly travellers. About 30% cheaper than single tickets.",
      pricePaise: 9999_00,
      validDays: 60,
      rides: 20,
    },
    {
      code: "STUDENT-1Y",
      name: "Student pass",
      kind: "STUDENT" as const,
      description:
        "20% off your own seat on every trip for a year. For students aged 16 to 30 with a valid college or school ID.",
      pricePaise: 199_00,
      validDays: 365,
      discountBps: 2000,
      needsVerification: true,
      minAge: 16,
      maxAge: 30,
    },
    {
      code: "SENIOR-1Y",
      name: "Senior citizen pass",
      kind: "SENIOR" as const,
      description: "25% off your own seat on every trip for a year, free for travellers aged 60 and over.",
      pricePaise: 0,
      validDays: 365,
      discountBps: 2500,
      needsVerification: true,
      minAge: 60,
    },
  ];
  for (const p of products) {
    await db.passProduct.upsert({ where: { code: p.code }, update: {}, create: p });
  }
  console.log(`Seeded ${products.length} pass types`);
}

main()
  .then(seedPasses)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
