import { bookingsReport, reportRange } from "@/lib/admin-data";
import { csvResponse, istStamp as ist, rupees } from "@/lib/csv";
import { db } from "@/lib/db";
import { istInstant } from "@/lib/time";

/** Bookings or passenger CSV for a date range; limited to one operator's routes when given. */
export async function reportCsv(url: URL, operatorId?: string) {
  const { from, to } = reportRange({
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });
  const kind = url.searchParams.get("kind") === "passengers" ? "passengers" : "bookings";

  const bookings = await bookingsReport(from, to, operatorId);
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
  return csvResponse(rows, `evgo-${kind}-${from}-to-${to}.csv`);
}
