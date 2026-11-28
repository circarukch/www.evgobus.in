// Fires several simultaneous holds for the same seat; exactly one must win.
import "dotenv/config";
import { createHeldBooking } from "../src/lib/booking";
import { db } from "../src/lib/db";

async function main() {
  const schedule = await db.schedule.findFirstOrThrow({
    where: { route: { code: "GNT-HYD" } },
    orderBy: { departMinutes: "desc" },
  });
  const date = "2026-12-01";
  const tries = Array.from({ length: 8 }, (_, i) =>
    createHeldBooking({
      scheduleId: schedule.id,
      serviceDate: date,
      from: "gnt-bus-stand",
      to: "hyd-miyapur",
      phone: `98765000${String(i).padStart(2, "0")}`,
      email: "",
      flexi: false,
      locale: "en",
      passengers: [{ seat: "9C", name: `Racer ${i}`, age: 30, gender: "M" }],
    }).then(
      () => "ok",
      (e: Error) => e.message,
    ),
  );
  const results = await Promise.all(tries);
  const wins = results.filter((r) => r === "ok").length;
  console.log(results);
  console.log(wins === 1 ? "PASS: exactly one booking held seat 9C" : `FAIL: ${wins} bookings held seat 9C`);
  await db.$disconnect();
  process.exit(wins === 1 ? 0 : 1);
}
main();
