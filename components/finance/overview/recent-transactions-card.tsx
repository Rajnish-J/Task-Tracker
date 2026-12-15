import Link from "next/link";
import { ArrowLeftRight, ChevronRight, Scale } from "lucide-react";

import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth, formatMonth, type MonthKey } from "@/lib/finance/month";
import type { TransactionListItem } from "@/lib/finance/transaction-queries";
import { cn } from "@/lib/utils";

// Recent transactions (spec 4 FT-OVER-04): the month's last 8. Income is
// green, expense is the default ink, transfers and adjustments are muted.
// Rows open the Transactions page for the month until spec 5's edit dialog
// exists.

function amountText(item: TransactionListItem): string {
  switch (item.kind) {
    case "income":
      return formatMoney(item.amountMinor, { sign: true });
    case "expense":
      return formatMoney(-item.amountMinor);
    case "transfer":
      return formatMoney(item.amountMinor);
    case "adjustment":
      return formatMoney(item.amountMinor, { sign: true });
  }
}

function rowLabel(item: TransactionListItem): string {
  if (item.description) return item.description;
  if (item.kind === "transfer") return `Transfer to ${item.toAccountName ?? "account"}`;
  if (item.kind === "adjustment") return "Balance adjustment";
  return item.categoryName ?? "Transaction";
}

function RowIcon({ item }: { item: TransactionListItem }) {
  const className =
    "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-base text-muted-foreground";
  if (item.kind === "transfer") {
    return (
      <span aria-hidden className={className}>
        <ArrowLeftRight className="size-4" />
      </span>
    );
  }
  if (item.kind === "adjustment") {
    return (
      <span aria-hidden className={className}>
        <Scale className="size-4" />
      </span>
    );
  }
  return (
    <span aria-hidden className={className}>
      {item.categoryIcon ?? (item.categoryName ? item.categoryName.charAt(0) : "•")}
    </span>
  );
}

export function RecentTransactionsCard({
  items,
  month,
  isCurrentMonth,
}: {
  items: TransactionListItem[];
  month: MonthKey;
  isCurrentMonth: boolean;
}) {
  const href = `/finance/transactions${isCurrentMonth ? "" : `?month=${month}`}`;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Recent transactions</CardTitle>
        {items.length > 0 ? (
          <CardAction>
            <Link
              href={href}
              className="inline-flex items-center gap-0.5 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              View all
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">No transactions in {formatMonth(month)} yet.</p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {items.map((item) => {
              const muted = item.kind === "transfer" || item.kind === "adjustment";
              const meta =
                item.kind === "transfer"
                  ? `${item.accountName} → ${item.toAccountName ?? "account"}`
                  : [item.categoryName, item.accountName].filter(Boolean).join(" · ");
              return (
                <li key={item.id}>
                  <Link
                    href={href}
                    className="flex items-center gap-3 rounded-lg px-2 py-2 outline-none transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
                      {formatDayMonth(item.occurredOn)}
                    </span>
                    <RowIcon item={item} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{rowLabel(item)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{meta}</span>
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-medium tabular-nums",
                        item.kind === "income" && "text-emerald-700 dark:text-emerald-400",
                        muted && "text-muted-foreground",
                      )}
                    >
                      {amountText(item)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
