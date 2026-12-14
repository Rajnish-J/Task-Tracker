import { formatMoney } from "@/lib/finance/money";
import type { MonthSummary } from "@/lib/finance/ledger";
import type { TransactionTotals } from "@/lib/finance/transaction-queries";
import { cn } from "@/lib/utils";

// The strip above the list (spec 5 FT-TXN-04): the month's Carried forward,
// Income, Spent and Remaining from the same getMonthSummary the Overview and
// Months pages use, so the carry-forward stays visible while editing. A
// filtered view adds "Filtered: ₹X spent / ₹Y income" over every matching row.
export function TransactionsSummary({
  summary,
  filtered,
}: {
  summary: MonthSummary | null;
  filtered: TransactionTotals | null;
}) {
  if (!summary && !filtered) return null;
  return (
    <div className="flex flex-col gap-2">
      {summary ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border bg-card/80 px-4 py-3 backdrop-blur sm:grid-cols-4">
          <Stat label="Carried forward" value={formatMoney(summary.carriedForward)} negative={summary.carriedForward < 0} />
          <Stat label="Income" value={formatMoney(summary.income)} />
          <Stat label="Spent" value={formatMoney(summary.spent)} />
          <Stat
            label={summary.isDeficit ? "Overspent" : summary.isInProgress ? "Remaining so far" : "Remaining"}
            value={formatMoney(summary.remaining)}
            negative={summary.isDeficit}
          />
        </dl>
      ) : null}
      {filtered ? (
        <p className="px-1 text-sm text-muted-foreground tabular-nums" aria-live="polite">
          Filtered: {formatMoney(filtered.spentMinor)} spent / {formatMoney(filtered.incomeMinor)} income
          <span className="ml-1">
            · {filtered.count} {filtered.count === 1 ? "transaction" : "transactions"}
          </span>
        </p>
      ) : null}
    </div>
  );
}

function Stat({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className={cn("mt-0.5 truncate text-lg font-semibold tracking-tight tabular-nums", negative && "text-destructive")}>
        {value}
      </dd>
    </div>
  );
}
