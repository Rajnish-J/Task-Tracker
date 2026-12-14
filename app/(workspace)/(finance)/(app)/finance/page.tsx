import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";
import { MonthHero, MonthHeroBeforeStart } from "@/components/finance/overview/month-hero";
import { OverviewSectionError } from "@/components/finance/overview/section-error";
import { parseFinanceMonth } from "@/lib/finance/month";
import { getOverviewData } from "@/lib/finance/view-data";
import { getHealthToday } from "@/lib/health/today";

export const metadata: Metadata = { title: "Overview" };

// The finance landing page (spec 4) for `?month=` (default: the current
// month). Everything is loaded on the server by getOverviewData; changing the
// month is a client navigation, so only this page re-renders.
export default async function FinanceOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = await getHealthToday();
  const { month } = parseFinanceMonth((await searchParams).month, today);
  const data = await getOverviewData(month, today);

  return (
    <>
      <FinanceHeader
        title="Overview"
        description="Where this month stands: what came in, what went out and what carries forward."
        monthScoped
      />
      <div className="flex flex-col gap-4">
        {data.state === "empty" ? (
          <FinancePagePlaceholder page="overview" title="No finance data yet" message="Add an account or import your history to see the month here." />
        ) : data.state === "before-start" && data.historyStart ? (
          <MonthHeroBeforeStart historyStart={data.historyStart} />
        ) : !data.hero.ok ? (
          <OverviewSectionError title="The month summary" />
        ) : data.hero.data ? (
          <MonthHero hero={data.hero.data} />
        ) : null}
      </div>
    </>
  );
}
