import Link from "next/link";
import { ChevronRight, PiggyBank, TriangleAlert } from "lucide-react";

import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { budgetLevel } from "@/lib/finance/budgets";
import type { BudgetLevel } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import type { MonthKey } from "@/lib/finance/month";
import type { OverviewBudgets } from "@/lib/finance/view-data";
import { cn } from "@/lib/utils";

// The budget widget (spec 4 FT-OVER-03): the top budgeted categories of the
// month by % used. The numbers come from getBudgets, the same loader as the
// Budgets page. Categories with spend but no budget are listed there, not here.

const METER: Record<BudgetLevel, string> = {
  neutral: "bg-foreground/70",
  warning: "bg-amber-500 dark:bg-amber-400",
  over: "bg-rose-500 dark:bg-rose-400",
};

function monthQuery(month: MonthKey, isCurrentMonth: boolean) {
  return isCurrentMonth ? "" : `?month=${month}`;
}

export function BudgetProgressCard({
  budgets,
  month,
  isCurrentMonth,
}: {
  budgets: OverviewBudgets;
  month: MonthKey;
  isCurrentMonth: boolean;
}) {
  const href = `/finance/budgets${monthQuery(month, isCurrentMonth)}`;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Budgets</CardTitle>
        {budgets.count > 0 ? (
          <CardAction>
            <Link
              href={href}
              className="inline-flex items-center gap-0.5 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              View all budgets
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {budgets.count === 0 ? (
          <div className="flex flex-col items-start gap-2 py-2">
            <p className="text-sm text-muted-foreground">No budgets yet. Set a monthly limit per category to track it here.</p>
            <Link
              href="/finance/budgets"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              <PiggyBank className="size-4" aria-hidden />
              Set monthly budgets
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col gap-3.5">
            {budgets.top.map((budget) => {
              const level = budgetLevel(budget.pct);
              const pct = Math.round(budget.pct);
              return (
                <li key={budget.categoryId} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {budget.icon ? <span aria-hidden className="mr-1.5">{budget.icon}</span> : null}
                      {budget.name}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 text-xs font-medium tabular-nums",
                        level === "warning" && "text-amber-700 dark:text-amber-400",
                        level === "over" && "text-destructive",
                      )}
                    >
                      {level === "over" ? <TriangleAlert className="size-3" aria-hidden /> : null}
                      {pct}%
                    </span>
                  </div>
                  <div
                    role="meter"
                    aria-label={`${budget.name} budget used`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(pct, 100)}
                    aria-valuetext={`${formatMoney(budget.spentMinor)} of ${formatMoney(budget.budgetMinor)}, ${pct}%${level === "over" ? ", over budget" : ""}`}
                    className="h-1.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={cn("h-full rounded-full", METER[level])}
                      style={{ width: `${Math.min(budget.pct, 100)}%` }}
                    />
                  </div>
                  <p className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>
                      {formatMoney(budget.spentMinor)} of {formatMoney(budget.budgetMinor)}
                    </span>
                    <span className={cn(budget.remainingMinor < 0 && "text-destructive")}>
                      {budget.remainingMinor < 0
                        ? `${formatMoney(-budget.remainingMinor)} over`
                        : `${formatMoney(budget.remainingMinor)} left`}
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
