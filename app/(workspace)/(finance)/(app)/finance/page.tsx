import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { AccountStripCard } from "@/components/finance/overview/account-strip";
import { BudgetProgressCard } from "@/components/finance/overview/budget-progress-card";
import { DueRecurringCard } from "@/components/finance/overview/due-recurring-card";
import { MonthHero, MonthHeroBeforeStart } from "@/components/finance/overview/month-hero";
import { RecentTransactionsCard } from "@/components/finance/overview/recent-transactions-card";
import { OverviewEmpty } from "@/components/finance/overview/overview-empty";
import { OverviewSectionError } from "@/components/finance/overview/section-error";
import { SixMonthTrend } from "@/components/finance/overview/six-month-trend";
import { parseFinanceMonth } from "@/lib/finance/month";
import { getOverviewData } from "@/lib/finance/view-data";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Overview" };

// The finance landing page (spec 4) for `?month=` (default: the current
// month). Everything is loaded on the server by getOverviewData; changing the
// month is a client navigation, so only this page re-renders.
export default async function FinanceOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = await getFinanceToday();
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
          <OverviewEmpty />
        ) : data.state === "before-start" && data.historyStart ? (
          <MonthHeroBeforeStart historyStart={data.historyStart} />
        ) : !data.hero.ok ? (
          <OverviewSectionError title="The month summary" />
        ) : data.hero.data ? (
          <MonthHero hero={data.hero.data} />
        ) : null}

        {data.state === "ok" ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {!data.accounts.ok ? (
              <OverviewSectionError title="Accounts" />
            ) : data.accounts.data ? (
              // One account collapses to a single line, full width.
              <div className={data.accounts.data.items.length === 1 ? "lg:col-span-3" : undefined}>
                <AccountStripCard strip={data.accounts.data} today={today} isCurrentMonth={data.isCurrentMonth} />
              </div>
            ) : null}
            {!data.budgets.ok ? (
              <OverviewSectionError title="Budgets" />
            ) : data.budgets.data ? (
              <BudgetProgressCard budgets={data.budgets.data} month={month} isCurrentMonth={data.isCurrentMonth} />
            ) : null}
            {/* Only the current month has due items, and only with rules. */}
            {!data.due.ok ? (
              <OverviewSectionError title="Due this month" />
            ) : data.due.data && data.due.data.ruleCount > 0 ? (
              <DueRecurringCard due={data.due.data} today={today} />
            ) : null}

            {!data.recent.ok ? (
              <OverviewSectionError title="Recent transactions" className="lg:col-span-2" />
            ) : data.recent.data ? (
              <div className="min-w-0 lg:col-span-2">
                <RecentTransactionsCard items={data.recent.data} month={month} isCurrentMonth={data.isCurrentMonth} />
              </div>
            ) : null}

            {!data.trend.ok ? (
              <OverviewSectionError title="The 6-month trend" />
            ) : (
              <SixMonthTrend points={data.trend.data} selected={month} />
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}
