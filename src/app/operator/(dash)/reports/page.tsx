import type { Metadata } from "next";
import { ReportView } from "@/components/admin/ReportView";
import { requireOperator } from "@/lib/operators";

export const metadata: Metadata = { title: "Reports" };

export default async function OperatorReports({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { operatorId } = await requireOperator("/operator/reports");
  return <ReportView range={await searchParams} csvBase="/operator/reports/csv" operatorId={operatorId} />;
}
