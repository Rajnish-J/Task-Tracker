import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/finance/money";
import type { ReportKpis } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// The Reports KPI row (spec 10 FT-REPORT-01). Every figure is a sum of the
// same ledger months the Months page lists, so they always agree with it.
export function ReportKpiRow({ kpis }: { kpis: ReportKpis }) {
  const items: { label: string; value: string; hint?: string; tone?: "negative" | "positive" }[] = [
    { label: "Income", value: formatMoney(kpis.incomeMinor) },
    { label: "Spent", value: formatMoney(kpis.spentMinor) },
    {
      label: "Net saved",
      value: formatMoney(kpis.netMinor, { sign: true }),
      tone: kpis.netMinor < 0 ? "negative" : "positive",
    },
    {
      label: "Savings rate",
      value: kpis.savingsRate === null ? "–" : `${Math.round(kpis.savingsRate * 100)}%`,
      hint: kpis.savingsRate === null ? "No income in range" : undefined,
      tone: kpis.savingsRate !== null && kpis.savingsRate < 0 ? "negative" : undefined,
    },
    {
      label: "Avg monthly spend",
      value: formatMoney(kpis.averageMonthlySpendMinor),
      hint: `over ${kpis.months} ${kpis.months === 1 ? "month" : "months"}`,
    },
    { label: "Balance now", value: formatMoney(kpis.balanceMinor), tone: kpis.balanceMinor < 0 ? "negative" : undefined },
  ];

  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <Card key={item.label} size="sm" className="bg-card/80 backdrop-blur">
          <CardContent className="space-y-0.5">
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd
              className={cn(
                "text-lg font-semibold tabular-nums",
                item.tone === "negative" && "text-destructive",
                item.tone === "positive" && "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {item.value}
            </dd>
            {item.hint ? <p className="text-[11px] text-muted-foreground">{item.hint}</p> : null}
          </CardContent>
        </Card>
      ))}
    </dl>
  );
}
