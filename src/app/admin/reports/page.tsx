import type { Metadata } from "next";
import { ReportView } from "@/components/admin/ReportView";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  return <ReportView range={await searchParams} csvBase="/admin/reports/csv" />;
}
