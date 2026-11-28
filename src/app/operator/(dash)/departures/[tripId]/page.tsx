import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageTitle, Pill, Table, btnGhost, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { requireOperator } from "@/lib/operators";
import { formatDay, formatTime, istInstant } from "@/lib/time";

export const metadata: Metadata = { title: "Passenger list" };

export default async function ManifestPage({ params }: { params: Promise<{ tripId: string }> }) {
  const { tripId } = await params;
  const { operatorId } = await requireOperator(`/operator/departures/${tripId}`);
  const trip = await db.trip.findFirst({
    where: { id: tripId, schedule: { route: { operatorId } } },
    include: {
      bus: true,
      schedule: {
        include: { route: { include: { stops: { include: { stop: true }, orderBy: { sequence: "asc" } } } } },
      },
      seats: {
        where: { booking: { status: { in: ["CONFIRMED", "COMPLETED"] } } },
        include: { booking: { select: { pnr: true, contactPhone: true, fromSeq: true, toSeq: true } } },
        orderBy: { seatCode: "asc" },
      },
    },
  });
  if (!trip) notFound();
  const date = trip.serviceDate.toISOString().slice(0, 10);
  const stops = trip.schedule.route.stops;
  const at = (seq: number) => {
    const rs = stops.find((s) => s.sequence === seq);
    return {
      name: rs?.stop.name ?? "?",
      landmark: rs?.stop.landmark,
      time: istInstant(date, trip.schedule.departMinutes + (rs?.offsetMinutes ?? 0)),
    };
  };
  const byPoint = stops
    .map((rs) => ({ rs, seats: trip.seats.filter((s) => s.fromSeq === rs.sequence) }))
    .filter((g) => g.seats.length > 0);
  const boarded = trip.seats.filter((s) => s.boardedAt).length;

  return (
    <>
      <PageTitle
        title={`${formatTime(istInstant(date, trip.schedule.departMinutes))} · ${trip.schedule.route.name}`}
        sub={`${formatDay(date, "long")} · ${trip.seats.length} passengers · ${boarded} boarded · ${trip.bus ? trip.bus.regNo : "no bus assigned"}`}
      >
        <Link href={`/operator/departures?date=${date}`} className={btnGhost}>
          ← Departures
        </Link>
      </PageTitle>
      {trip.status === "CANCELLED" && (
        <p className="mb-4">
          <Pill tone="red">Cancelled</Pill>
        </p>
      )}
      {byPoint.length === 0 && <Card>No passengers yet.</Card>}
      <div className="grid gap-4">
        {byPoint.map(({ rs, seats }) => {
          const p = at(rs.sequence);
          return (
            <Card key={rs.id} title={`${formatTime(p.time)} · Pickup at ${p.name} · ${seats.length}`}>
              {p.landmark && <p className="-mt-2 mb-2 text-xs text-slate-500">{p.landmark}</p>}
              <Table head={["Seat", "Passenger", "Drop", "PNR / phone", "Boarded"]}>
                {seats.map((s) => {
                  const drop = at(s.toSeq);
                  return (
                    <tr key={s.id}>
                      <td className={`${td} font-bold`}>{s.seatCode}</td>
                      <td className={td}>
                        {s.passengerName}
                        <span className="block text-xs text-slate-500">
                          {s.passengerGender === "F" ? "Female" : s.passengerGender === "M" ? "Male" : "Other"},{" "}
                          {s.passengerAge}
                        </span>
                      </td>
                      <td className={td}>
                        {drop.name}
                        <span className="block text-xs text-slate-500">{formatTime(drop.time)}</span>
                      </td>
                      <td className={td}>
                        <span className="font-mono text-xs font-bold">{s.booking.pnr}</span>
                        <a
                          href={`tel:+91${s.booking.contactPhone}`}
                          className="block text-xs text-brand-800 hover:underline"
                        >
                          {s.booking.contactPhone}
                        </a>
                      </td>
                      <td className={td}>{s.boardedAt ? <Pill tone="green">Yes</Pill> : "—"}</td>
                    </tr>
                  );
                })}
              </Table>
            </Card>
          );
        })}
      </div>
    </>
  );
}
