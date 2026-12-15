import { budgetLevel } from "@/lib/finance/budgets";
import type { BudgetLevel } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

// Fill colour per level (spec 8 FT-BUDGET-03 thresholds): neutral below 80%,
// warning from 80% to 100%, over above 100%. Shared by the Overview widget
// and the Budgets page so both colour a budget the same way.
export const BUDGET_METER_FILL: Record<BudgetLevel, string> = {
  neutral: "bg-foreground/70",
  warning: "bg-amber-500 dark:bg-amber-400",
  over: "bg-rose-500 dark:bg-rose-400",
};

export const BUDGET_PCT_TEXT: Record<BudgetLevel, string> = {
  neutral: "",
  warning: "text-amber-700 dark:text-amber-400",
  over: "text-destructive",
};

// A thin bar of how much of the budget is used (capped at full). A meter role
// with a spoken value, since the colour alone says nothing to a screen reader.
export function BudgetMeter({
  name,
  spentMinor,
  budgetMinor,
  pct,
  className,
}: {
  name: string;
  spentMinor: number;
  budgetMinor: number;
  pct: number;
  className?: string;
}) {
  const level = budgetLevel(pct);
  const rounded = Math.round(pct);
  return (
    <div
      role="meter"
      aria-label={`${name} budget used`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(rounded, 100)}
      aria-valuetext={`${formatMoney(spentMinor)} of ${formatMoney(budgetMinor)}, ${rounded}%${level === "over" ? ", over budget" : ""}`}
      className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none", BUDGET_METER_FILL[level])}
        style={{ width: `${Math.min(pct, 100)}%` }}
      />
    </div>
  );
}
