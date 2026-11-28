import type { Metadata } from "next";
import { createPassProductAction, reviewPassAction, togglePassProductAction } from "@/app/admin/actions";
import {
  Card,
  Flash,
  PageTitle,
  Pill,
  Stat,
  Table,
  btn,
  btnDanger,
  btnGhost,
  input,
  label,
  td,
} from "@/components/admin/ui";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";

export const metadata: Metadata = { title: "Passes" };

export default async function AdminPassesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const me = await currentUser();
  const admin = me?.role === "ADMIN";
  const [queue, products, routes, active] = await Promise.all([
    db.userPass.findMany({
      where: { status: "PENDING_VERIFICATION" },
      include: { product: true, user: { select: { phone: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.passProduct.findMany({
      include: { route: true, _count: { select: { passes: { where: { status: "ACTIVE" } } } } },
      orderBy: [{ kind: "asc" }, { pricePaise: "asc" }],
    }),
    db.route.findMany({ orderBy: { code: "asc" } }),
    db.userPass.aggregate({ where: { status: "ACTIVE" }, _count: true, _sum: { pricePaise: true } }),
  ]);

  return (
    <>
      <PageTitle title="Passes" sub="Commuter ride packs and student and senior discount cards" />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Waiting for ID check" value={String(queue.length)} />
        <Stat label="Active passes" value={String(active._count)} />
        <Stat label="Pass sales (active)" value={formatPaise(active._sum.pricePaise ?? 0)} />
        <Stat label="On sale" value={String(products.filter((p) => p.active).length)} />
      </div>

      <Card title="ID checks" className="mt-5">
        {queue.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing waiting.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {queue.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="text-sm">
                  <p className="font-bold text-brand-950">
                    {p.holderName}
                    {p.holderAge ? `, ${p.holderAge}` : ""} · {p.product.name}
                  </p>
                  <p className="text-slate-600">
                    ID <b className="font-mono">{p.idNumber}</b> · {p.user.phone} · paid {formatPaise(p.pricePaise)}
                  </p>
                </div>
                <form action={reviewPassAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="passId" value={p.id} />
                  <input name="note" placeholder="Note (shown to customer)" className={`${input} w-56`} />
                  <button name="decision" value="approve" className={btn}>
                    Approve
                  </button>
                  <button name="decision" value="reject" className={btnDanger}>
                    Reject and refund
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Pass types" className="mt-5">
        <Table head={["Pass", "Price", "Gives", "Valid", "Active holders", "", ""]}>
          {products.map((p) => (
            <tr key={p.id}>
              <td className={td}>
                <b>{p.name}</b>
                <p className="text-xs text-slate-500">
                  {p.kind.toLowerCase()}
                  {p.route ? ` · ${p.route.code}` : ""}
                  {p.minAge || p.maxAge ? ` · ages ${p.minAge ?? ""}–${p.maxAge ?? ""}` : ""}
                </p>
              </td>
              <td className={`${td} tabular-nums`}>{formatPaise(p.pricePaise)}</td>
              <td className={td}>{p.rides ? `${p.rides} rides` : `${(p.discountBps ?? 0) / 100}% off a seat`}</td>
              <td className={td}>{p.validDays} days</td>
              <td className={td}>{p._count.passes}</td>
              <td className={td}>{p.active ? <Pill tone="green">On sale</Pill> : <Pill>Off sale</Pill>}</td>
              <td className={td}>
                {admin && (
                  <form action={togglePassProductAction}>
                    <input type="hidden" name="productId" value={p.id} />
                    <button className={btnGhost}>{p.active ? "Take off sale" : "Put on sale"}</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {admin && (
        <Card title="New pass type" className="mt-5">
          <form action={createPassProductAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={label}>
              Type
              <select name="kind" className={input}>
                <option value="COMMUTER">Commuter (ride pack)</option>
                <option value="STUDENT">Student (discount, ID check)</option>
                <option value="SENIOR">Senior (discount, ID check)</option>
              </select>
            </label>
            <label className={label}>
              Name
              <input name="name" required placeholder="Commuter 10" className={input} />
            </label>
            <label className={label}>
              Price, ₹
              <input name="price" required inputMode="numeric" className={input} />
            </label>
            <label className={label}>
              Valid for, days
              <input name="validDays" required inputMode="numeric" defaultValue="30" className={input} />
            </label>
            <label className={label}>
              Rides (commuter)
              <input name="rides" inputMode="numeric" className={input} />
            </label>
            <label className={label}>
              Discount % (student/senior)
              <input name="discount" inputMode="decimal" className={input} />
            </label>
            <label className={label}>
              Route (optional)
              <select name="routeId" className={input}>
                <option value="">Any route</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>
                Min age
                <input name="minAge" inputMode="numeric" className={input} />
              </label>
              <label className={label}>
                Max age
                <input name="maxAge" inputMode="numeric" className={input} />
              </label>
            </div>
            <label className={`${label} sm:col-span-2 lg:col-span-3`}>
              Description
              <input name="description" className={input} />
            </label>
            <button className={`${btn} self-end`}>Put on sale</button>
          </form>
        </Card>
      )}
    </>
  );
}
