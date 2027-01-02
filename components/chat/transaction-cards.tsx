"use client";

import * as React from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { CARDS_SHOWN, dueText } from "@/lib/ai/found-tasks";
import { transactionPath, type FoundTransaction } from "@/lib/ai/found-transactions";
import { cn } from "@/lib/utils";

const nameOf = ({ description, subcategory, category, kind }: FoundTransaction) =>
  description ?? subcategory ?? category ?? kind;

// Transactions a search found, each opening the list on its day.
export function TransactionCards({
  transactions,
  total,
}: {
  transactions: FoundTransaction[];
  total: number;
}) {
  const [all, setAll] = React.useState(false);
  const shown = all ? transactions : transactions.slice(0, CARDS_SHOWN);

  return (
    <div className="space-y-1.5 px-1.5 py-1">
      <ul aria-label="Transactions found" className="divide-y overflow-hidden rounded-lg border bg-card">
        {shown.map((row) => (
          <li key={row.id}>
            <Link
              href={transactionPath(row)}
              className="flex items-start justify-between gap-3 px-3 py-2 transition-colors hover:bg-accent"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{nameOf(row)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[
                    dueText(row.date),
                    row.category,
                    row.toAccount ? `${row.account} → ${row.toAccount}` : row.account,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm font-medium tabular-nums",
                  row.kind === "income" && "text-emerald-600 dark:text-emerald-400",
                )}
              >
                {row.kind === "income" ? "+" : ""}
                {row.amount}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!all && transactions.length > CARDS_SHOWN ? (
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setAll(true)}>
          Show {transactions.length - CARDS_SHOWN} more
        </Button>
      ) : null}
      {total > transactions.length && (all || transactions.length <= CARDS_SHOWN) ? (
        <p className="text-xs text-muted-foreground">
          And {total - transactions.length} more. Narrow the search to see them.
        </p>
      ) : null}
    </div>
  );
}
