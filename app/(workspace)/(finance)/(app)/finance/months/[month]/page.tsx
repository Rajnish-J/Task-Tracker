import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";
import { formatMonth, isSelectableMonth } from "@/lib/finance/month";
import { getHealthToday } from "@/lib/health/today";

type Params = Promise<{ month: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { month } = await params;
  const today = await getHealthToday();
  return { title: isSelectableMonth(month, today) ? formatMonth(month) : "Month" };
}

// One month's statement (spec 6). The segment is a YYYY-MM key; a malformed
// or future month is a 404.
export default async function FinanceMonthStatementPage({ params }: { params: Params }) {
  const { month } = await params;
  const today = await getHealthToday();
  if (!isSelectableMonth(month, today)) notFound();

  return (
    <>
      <FinanceHeader
        title={formatMonth(month)}
        description="Opening balance, every transaction and the closing balance that carries forward."
        breadcrumb={{ parent: { label: "Months", href: "/finance/months" } }}
      />
      <FinancePagePlaceholder page="months" message="The month statement arrives with spec 6." />
    </>
  );
}
