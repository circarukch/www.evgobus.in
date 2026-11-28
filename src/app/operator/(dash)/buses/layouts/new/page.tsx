import type { Metadata } from "next";
import Link from "next/link";
import { createLayoutAction } from "@/app/operator/actions";
import { Flash, PageTitle } from "@/components/admin/ui";
import { LayoutBuilder } from "@/components/operator/LayoutBuilder";
import { requireOperator } from "@/lib/operators";

export const metadata: Metadata = { title: "New seat layout" };

export default async function NewLayout({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireOperator("/operator/buses/layouts/new");
  const sp = await searchParams;
  return (
    <>
      <PageTitle title="Draw a seat layout" sub="Customers see this seat map when they pick seats on your bus.">
        <Link href="/operator/buses" className="text-sm font-semibold text-brand-800 hover:underline">
          ← Buses & seats
        </Link>
      </PageTitle>
      <Flash ok={sp.ok} error={sp.error} />
      <LayoutBuilder action={createLayoutAction} />
    </>
  );
}
