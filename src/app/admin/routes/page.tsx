import type { Metadata } from "next";
import Link from "next/link";
import { createRouteAction, createStopAction } from "@/app/admin/actions";
import { Card, Flash, PageTitle, Pill, Table, btn, input, label, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/staff";

export const metadata: Metadata = { title: "Routes & fares" };

export default async function RoutesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireAdmin("/admin/routes");
  const sp = await searchParams;
  const [routes, stops] = await Promise.all([
    db.route.findMany({
      include: {
        operator: { select: { name: true } },
        _count: { select: { stops: true, fares: true, schedules: { where: { active: true } } } },
      },
      orderBy: { code: "asc" },
    }),
    db.stop.findMany({ orderBy: [{ city: "asc" }, { name: "asc" }] }),
  ]);

  return (
    <>
      <PageTitle title="Routes & fares" sub="Stops, timings and the fare chart for each route" />
      <Flash ok={sp.ok} error={sp.error} />

      <Card>
        <Table head={["Route", "Stops", "Fares", "Departures", "Status"]}>
          {routes.map((r) => (
            <tr key={r.id}>
              <td className={td}>
                <Link href={`/admin/routes/${r.id}`} className="font-bold text-brand-900 hover:underline">
                  {r.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {r.code} · {r.distanceKm} km · {r.operator.name}
                </p>
              </td>
              <td className={td}>{r._count.stops}</td>
              <td className={td}>{r._count.fares}</td>
              <td className={td}>{r._count.schedules}</td>
              <td className={td}>{r.active ? <Pill tone="green">Live</Pill> : <Pill>Paused</Pill>}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="New route">
          <form action={createRouteAction} className="grid gap-3">
            <div className="grid grid-cols-3 gap-2">
              <label className={label}>
                Code
                <input name="code" required placeholder="GNT-VJA" className={input} />
              </label>
              <label className={label}>
                From city
                <input name="origin" required placeholder="Guntur" className={input} />
              </label>
              <label className={label}>
                To city
                <input name="dest" required placeholder="Vijayawada" className={input} />
              </label>
            </div>
            <label className={label}>
              Stops in order, one per line: stop code, minutes from start, km from start, board y/n, drop y/n, halt
              minutes (optional)
              <textarea
                name="stops"
                required
                rows={6}
                className={`${input} py-2 font-mono`}
                placeholder={"gnt-bus-stand, 0, 0, y, n\nvja-benz-circle, 55, 35, y, y\nvja-pnbs, 70, 40, n, y"}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>
                Starting fare, ₹ per km
                <input name="perKm" defaultValue="2.2" inputMode="decimal" className={input} />
              </label>
              <label className={label}>
                Minimum fare, ₹
                <input name="min" defaultValue="150" inputMode="numeric" className={input} />
              </label>
            </div>
            <button className={btn}>Create route</button>
          </form>
        </Card>

        <Card title="Stops">
          <form action={createStopAction} className="grid gap-2 sm:grid-cols-2">
            <label className={label}>
              Name
              <input name="name" required placeholder="Benz Circle" className={input} />
            </label>
            <label className={label}>
              City
              <input name="city" required placeholder="Vijayawada" className={input} />
            </label>
            <label className={label}>
              Landmark
              <input name="landmark" placeholder="Opp. bus bay" className={input} />
            </label>
            <label className={label}>
              Code (optional)
              <input name="slug" placeholder="vja-benz-circle" className={input} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="hub" /> EVGO charging station
            </label>
            <button className={btn}>Add stop</button>
          </form>
          <ul className="mt-4 max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm">
            {stops.map((s) => (
              <li key={s.id} className="flex justify-between gap-2 py-1.5">
                <span>
                  {s.name}, {s.city} {s.isEvgoHub && <Pill tone="green">EVGO Station</Pill>}
                </span>
                <code className="text-xs text-slate-500">{s.slug}</code>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
