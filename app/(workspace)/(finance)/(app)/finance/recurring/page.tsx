import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { DueList, UpcomingList } from "@/components/finance/recurring/due-list";
import { Suggestions } from "@/components/finance/recurring/suggestions";
import { RulesTable } from "@/components/finance/recurring/rules-table";
import { getRecurringPage } from "@/lib/finance/data";
import { formatMoney } from "@/lib/finance/money";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Recurring" };

// Due items at the top, rules below (spec 9 FT-RECUR-03). Posting from here
// and from the Overview's "Due" card goes through the same actions. History
// suggestions (FT-RECUR-04) show above the rules, and in the empty state.
export default async function FinanceRecurringPage() {
  const today = await getFinanceToday();
  const page = await getRecurringPage(today);
  const { incomeMinor, expenseMinor } = page.commitment;

  return (
    <>
      <FinanceHeader title="Recurring" description="Salary, rent, EMIs and subscriptions, and what is due this month." monthScoped />
      <div className="flex flex-col gap-4">
        {page.rules.length > 0 ? (
          <>
            <p className="text-sm text-muted-foreground tabular-nums">
              Recurring: {formatMoney(incomeMinor)} income · {formatMoney(expenseMinor)} expenses per month
            </p>
            <DueList due={page.due} today={today} />
            <UpcomingList items={page.upcoming} />
          </>
        ) : null}
        <Suggestions suggestions={page.suggestions} />
        <RulesTable rules={page.rules} />
      </div>
    </>
  );
}
