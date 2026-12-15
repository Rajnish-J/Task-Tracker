import { ArrowDown, ArrowUp } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth } from "@/lib/finance/month";
import type { ComparisonRow, MonthComparison as Comparison } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// This month vs average (spec 10 FT-REPORT-05): per spending category, the
// current month so far against the monthly average of the earlier months in
// the range. Spending up is red, down is green, and each change is written out
// (▲/▼ and the percentage), so colour is never the only signal.

function Delta({ row }: { row: ComparisonRow }) {
  if (row.deltaPct === null) return <span className="text-xs text-muted-foreground">new</span>;
  const pct = Math.round(Math.abs(row.deltaPct) * 100);
  if (pct === 0) return <span className="text-xs text-muted-foreground">same</span>;
  const up = row.deltaPct > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        up ? "text-destructive" : "text-emerald-600 dark:text-emerald-400",
      )}
    >
      <Icon aria-hidden className="size-3" />
      <span className="sr-only">{up ? "Up" : "Down"} </span>
      {pct}%
    </span>
  );
}

export function MonthComparison({ comparison }: { comparison: Comparison }) {
  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>{formatMonth(comparison.month)} vs average</CardTitle>
        <CardDescription>
          Spending so far this month against the monthly average of the {comparison.baselineMonths} earlier{" "}
          {comparison.baselineMonths === 1 ? "month" : "months"} in this range.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {comparison.rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No spending to compare yet.</p>
        ) : (
          <table className="w-full text-sm">
            <caption className="sr-only">Spending by category: this month and the earlier monthly average</caption>
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-1.5 font-normal">Category</th>
                <th scope="col" className="pb-1.5 text-right font-normal">This month</th>
                <th scope="col" className="pb-1.5 text-right font-normal">Average</th>
                <th scope="col" className="pb-1.5 text-right font-normal">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {comparison.rows.map((row) => (
                <tr key={row.id ?? row.name}>
                  <th scope="row" className="py-1.5 text-left font-medium">
                    {row.name}
                    {row.archived ? <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">archived</span> : null}
                  </th>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(row.currentMinor)}</td>
                  <td className="py-1.5 text-right text-muted-foreground tabular-nums">{formatMoney(row.averageMinor)}</td>
                  <td className="py-1.5 text-right">
                    <Delta row={row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
