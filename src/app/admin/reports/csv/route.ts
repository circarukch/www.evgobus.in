import { currentUser } from "@/lib/auth";
import { bookingsReport, reportRange } from "@/lib/admin-data";
import { db } from "@/lib/db";
import { isStaff } from "@/lib/staff";
import { istInstant } from "@/lib/time";

export const dynamic = "force-dynamic";

/** Quote a CSV cell. A leading = + - @ is neutralised so spreadsheets don't run it as a formula. */
function cell(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const ist = (d: Date | null) =>
  d ? d.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }).replace(",", "") : "";
const rupees = (p: number | null) => (p == null ? "" : (p / 100).toFixed(2));

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || !isStaff(user.role)) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const { from, to } = reportRange({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });
  const kind = url.searchParams.get("kind") === "passengers" ? "passengers" : "bookings";

  const bookings = await bookingsReport(from, to);
  const stops = new Map((await db.stop.findMany({ select: { id: true, name: true } })).map((s) => [s.id, s.name]));
  const rows: unknown[][] = [];
  if (kind === "bookings") {
    rows.push([
      "PNR",
      "Booked at (IST)",
      "Status",
      "Route",
      "Travel date",
      "Departs",
      "From",
      "To",
      "Seats",
      "Phone",
      "Email",
      "Flexi",
      "Total (INR)",
      "Refund (INR)",
      "Cancelled at (IST)",
      "Source",
    ]);
    for (const b of bookings) {
      const date = b.trip.serviceDate.toISOString().slice(0, 10);
      rows.push([
        b.pnr,
        ist(b.createdAt),
        b.status,
        b.trip.schedule.route.code,
        date,
        ist(istInstant(date, b.trip.schedule.departMinutes)).slice(11, 16),
        stops.get(b.fromStopId),
        stops.get(b.toStopId),
        b.seats.map((s) => s.seatCode).join(" "),
        b.contactPhone,
        b.contactEmail,
        b.flexi ? "yes" : "no",
        rupees(b.totalPaise),
        rupees(b.refundPaise),
        ist(b.cancelledAt),
        b.source,
      ]);
    }
  } else {
    const seats = await db.bookingSeat.findMany({
      where: { bookingId: { in: bookings.map((b) => b.id) } },
      orderBy: [{ bookingId: "asc" }, { seatCode: "asc" }],
    });
    const byId = new Map(bookings.map((b) => [b.id, b]));
    rows.push(["PNR", "Status", "Travel date", "Route", "Seat", "Passenger", "Age", "Gender", "Fare (INR)", "Phone"]);
    for (const s of seats) {
      const b = byId.get(s.bookingId)!;
      rows.push([
        b.pnr,
        b.status,
        b.trip.serviceDate.toISOString().slice(0, 10),
        b.trip.schedule.route.code,
        s.seatCode,
        s.passengerName,
        s.passengerAge,
        s.passengerGender,
        rupees(s.farePaise),
        b.contactPhone,
      ]);
    }
  }
  const body = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="evgo-${kind}-${from}-to-${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
