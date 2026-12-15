import type * as React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FinanceHeader } from "@/components/finance/finance-header";
import { CategoriesSection } from "@/components/finance/reports/categories-section";
import { BalanceChart } from "@/components/finance/reports/balance-chart";
import { IncomeExpenseChart } from "@/components/finance/reports/income-expense-chart";
import { MonthComparison } from "@/components/finance/reports/month-comparison";
import { ReportFilters } from "@/components/finance/reports/report-filters";
import { ReportKpiRow } from "@/components/finance/reports/report-kpis";
import { TopSpends } from "@/components/finance/reports/top-spends";
import { getFinanceAccounts, getReportData } from "@/lib/finance/data";
import { formatMonth } from "@/lib/finance/month";
import { resolveAccountParam } from "@/lib/finance/months";
import { buildBalancePoints, buildCategoryBreakdown, buildCategoryTrend, buildMonthComparison, DEFAULT_REPORT_RANGE, isCanonicalRange, parseReportRange, REPORT_SECTIONS } from "@/lib/finance/reports";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Reports" };

// One anchored section (`#income-expense`, …) of the page.
function ReportSection({ id, children }: { id: (typeof REPORT_SECTIONS)[number]["id"]; children?: React.ReactNode }) {
  const label = REPORT_SECTIONS.find((section) => section.id === id)?.label;
  return (
    <section id={id} aria-label={label} className="scroll-mt-20">
      {children}
    </section>
  );
}

type SearchParams = Record<string, string | string[] | undefined>;

// Spec 10 FT-REPORT-01: the frame. `?range=` (3m|6m|12m|ytd|all, default 12m)
// and `?account=` drive one loader, getReportData, and a bad value is
// replaced by its canonical form instead of failing.
export default async function FinanceReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const range = parseReportRange(params.range);
  if (params.range !== undefined && !isCanonicalRange(params.range, range)) {
    const next = new URLSearchParams();
    if (range !== DEFAULT_REPORT_RANGE) next.set("range", range);
    const account = Array.isArray(params.account) ? params.account[0] : params.account;
    if (account) next.set("account", account);
    const query = next.toString();
    redirect(query ? `/finance/reports?${query}` : "/finance/reports");
  }

  const today = await getFinanceToday();
  const accounts = await getFinanceAccounts();
  const { accountId, fellBack } = resolveAccountParam(
    params.account,
    accounts.map((account) => ({ id: account.id, archived: account.archivedAt !== null })),
  );
  const data = await getReportData(range, accountId, today);

  const monthKeys = data ? data.months.map((month) => month.month) : [];

  const comparison = data ? buildMonthComparison(data.categorySums, data.categories, monthKeys) : null;

  return (
    <>
      <FinanceHeader
        title="Reports"
        description="Where your money goes, and whether you're saving."
        actions={
          <ReportFilters
            range={range}
            accountId={accountId}
            accounts={accounts.filter((a) => a.archivedAt === null).map((a) => ({ id: a.id, name: a.name }))}
          />
        }
      />
      <div className="flex flex-col gap-4">
        {fellBack ? (
          <p role="status" className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            That account isn&apos;t available, so all accounts are shown.
          </p>
        ) : null}
        {data === null ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-14 text-center">
            <p className="font-medium">No reports yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Add a transaction and your trends and category breakdowns show up here.
            </p>
          </div>
        ) : (
          <>
            {data.resolved.startsAtHistory ? (
              <p role="note" className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
                Your history starts in {formatMonth(data.resolved.from)}, so the charts begin there.
              </p>
            ) : null}
            <ReportKpiRow kpis={data.kpis} />
            <nav aria-label="Report sections" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {REPORT_SECTIONS.map((section) => (
                <a key={section.id} href={`#${section.id}`} className="text-muted-foreground hover:text-foreground">
                  {section.label}
                </a>
              ))}
            </nav>
            <ReportSection id="income-expense">
              <IncomeExpenseChart points={data.points} account={accountId} />
            </ReportSection>
            <ReportSection id="balance">
              <BalanceChart {...buildBalancePoints(data.months, data.byAccount, accounts, data.adjustments)} />
            </ReportSection>
            <ReportSection id="categories">
              <CategoriesSection
                reports={{
                  expense: {
                    breakdown: buildCategoryBreakdown(data.categorySums, data.categories, "expense"),
                    trend: buildCategoryTrend(data.categorySums, data.categories, "expense", monthKeys),
                  },
                  income: {
                    breakdown: buildCategoryBreakdown(data.categorySums, data.categories, "income"),
                    trend: buildCategoryTrend(data.categorySums, data.categories, "income", monthKeys),
                  },
                }}
              />
            </ReportSection>
            <ReportSection id="top-spends">
              <div className="grid gap-4 lg:grid-cols-2">
                <TopSpends rows={data.topSpends} />
                {comparison ? <MonthComparison comparison={comparison} /> : null}
              </div>
            </ReportSection>
          </>
        )}
      </div>
    </>
  );
}
