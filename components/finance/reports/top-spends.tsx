"use client";

import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { categoryLine, rowLabel } from "@/components/finance/transaction-row-parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth } from "@/lib/finance/month";
import type { TransactionRow } from "@/lib/finance/transaction-queries";

// Top spends (spec 10 FT-REPORT-05): the biggest expenses in the range. The
// loader only returns expense rows, so transfers and adjustments never show.
// Each row opens the edit dialog.
export function TopSpends({ rows }: { rows: TransactionRow[] }) {
  const { openEdit } = useTransactionDialog();

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Top spends</CardTitle>
        <CardDescription>The {rows.length > 1 ? `${rows.length} biggest expenses` : "biggest expense"} in this range.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No expenses in this range.</p>
        ) : (
          <ol className="divide-y">
            {rows.map((row, index) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => openEdit(row)}
                  aria-label={`Edit ${rowLabel(row)}, ${formatMoney(row.amountMinor)} on ${formatDayMonth(row.occurredOn)}`}
                  className="flex w-full items-center gap-3 rounded px-1 py-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span aria-hidden className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{rowLabel(row)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatDayMonth(row.occurredOn)} {row.occurredOn.slice(0, 4)} · {categoryLine(row)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium tabular-nums">{formatMoney(-row.amountMinor)}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
