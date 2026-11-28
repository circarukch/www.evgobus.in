import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { Card, PageTitle, Stat, Table, btnGhost, input, td } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { istDateString, istInstant } from "@/lib/time";

export const metadata: Metadata = { title: "Customer Database" };

const when = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

/** Everyone who has logged in or booked as a customer. Customers create their own accounts by logging in. */
export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const digits = q.replace(/\D/g, "");
  const where: Prisma.UserWhereInput = {
    role: "CUSTOMER",
    ...(q
      ? {
          OR: [
            ...(digits.length >= 3 ? [{ phone: { contains: digits.slice(-10) } }] : []),
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const monthStart = istInstant(`${istDateString().slice(0, 8)}01`, 0);
  const [total, newThisMonth, customers] = await Promise.all([
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.user.count({ where: { role: "CUSTOMER", createdAt: { gte: monthStart } } }),
    db.user.findMany({
      where,
      include: {
        _count: { select: { bookings: { where: { status: { in: ["CONFIRMED", "COMPLETED"] } } } } },
        bookings: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return (
    <>
      <PageTitle title="Customer Database" sub="Customers sign up themselves by logging in with their mobile number.">
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Name, mobile or email" className={`${input} w-56`} />
          <button className={btnGhost}>Search</button>
        </form>
      </PageTitle>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Customers" value={total.toLocaleString("en-IN")} />
        <Stat label="New this month" value={newThisMonth.toLocaleString("en-IN")} />
      </div>
      <Card title={q ? `Results for “${q}”` : "Latest customers"}>
        {customers.length === 0 ? (
          <p className="text-sm text-slate-500">No customers found.</p>
        ) : (
          <Table head={["Customer", "Mobile", "Email", "Trips booked", "Last booking", "EVGO Miles", "Joined"]}>
            {customers.map((c) => (
              <tr key={c.id}>
                <td className={`${td} font-semibold`}>{c.name ?? "—"}</td>
                <td className={td}>
                  <Link href={`/admin/bookings?q=${c.phone}`} className="font-mono text-brand-800 hover:underline">
                    {c.phone}
                  </Link>
                </td>
                <td className={td}>{c.email ?? "—"}</td>
                <td className={`${td} tabular-nums`}>{c._count.bookings}</td>
                <td className={td}>{c.bookings[0] ? when(c.bookings[0].createdAt) : "—"}</td>
                <td className={`${td} tabular-nums`}>{c.milesBalance}</td>
                <td className={td}>{when(c.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
