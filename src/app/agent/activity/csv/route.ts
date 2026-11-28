import { currentUser } from "@/lib/auth";
import { agentBookings, agentLedger, parseActivityFilter } from "@/lib/agent";
import { csvResponse, istStamp, rupees } from "@/lib/csv";
import { istInstant } from "@/lib/time";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = {
  TOPUP: "Top-up",
  BOOKING: "Ticket sold",
  COMMISSION: "Commission",
  REFUND: "Refund",
  COMMISSION_REVERSAL: "Commission reversed",
  ADJUSTMENT: "Adjustment",
};

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== "AGENT" || !user.agentId) return new Response("Not found", { status: 404 });
  const f = parseActivityFilter(Object.fromEntries(new URL(req.url).searchParams));
  const rows: unknown[][] = [];

  if (f.view === "wallet") {
    const { rows: ledger, pnrs } = await agentLedger(user.agentId, f, 20_000);
    rows.push(["When (IST)", "Type", "PNR", "Note", "Amount (INR)", "Balance after (INR)"]);
    for (const l of ledger.reverse())
      rows.push([
        istStamp(l.createdAt),
        KIND[l.kind] ?? l.kind,
        l.bookingId ? pnrs.get(l.bookingId) : "",
        l.note,
        rupees(l.amountPaise),
        rupees(l.balanceAfter),
      ]);
  } else {
    const bookings = await agentBookings(user.agentId, f, 20_000);
    rows.push([
      "PNR",
      "Your reference",
      "Group",
      "Status",
      "Booked at (IST)",
      "Cancelled at (IST)",
      "Operator",
      "Route",
      "Travel date",
      "Departs",
      "From",
      "To",
      "Seats",
      "Passengers",
      "Phone",
      "Price (INR)",
      "Commission (INR)",
      "Refund (INR)",
    ]);
    for (const b of bookings) {
      const date = b.trip.serviceDate.toISOString().slice(0, 10);
      const stop = (seq: number) => b.trip.schedule.route.stops.find((s) => s.sequence === seq)?.stop.name;
      rows.push([
        b.pnr,
        b.partnerRef,
        b.groupName,
        b.status,
        istStamp(b.createdAt),
        istStamp(b.cancelledAt),
        b.trip.schedule.route.operator.name,
        b.trip.schedule.route.code,
        date,
        istStamp(istInstant(date, b.trip.schedule.departMinutes)).slice(11, 16),
        stop(b.fromSeq),
        stop(b.toSeq),
        b.seats.map((s) => s.seatCode).join(" "),
        b.seats.map((s) => s.passengerName).join("; "),
        b.contactPhone,
        rupees(b.totalPaise),
        rupees(b.agentCommissionPaise),
        rupees(b.refundPaise),
      ]);
    }
  }
  return csvResponse(rows, `evgo-agent-${f.view}-${f.from}-to-${f.to}.csv`);
}
