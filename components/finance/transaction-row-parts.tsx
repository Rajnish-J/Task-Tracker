import { ArrowLeftRight, Scale } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/finance/money";
import type { TransactionRow } from "@/lib/finance/transaction-queries";
import { cn } from "@/lib/utils";

// Pieces of one transaction row shared by the desktop table and the phone
// card list (spec 5 FT-TXN-04): the label, the category line, the signed
// amount in the same colours as the Overview's recent list (income green,
// expense the default ink, transfers and adjustments muted) and the badges.

export function amountText(row: Pick<TransactionRow, "kind" | "amountMinor">): string {
  switch (row.kind) {
    case "income":
      return formatMoney(row.amountMinor, { sign: true });
    case "expense":
      return formatMoney(-row.amountMinor);
    case "transfer":
      return formatMoney(row.amountMinor);
    case "adjustment":
      return formatMoney(row.amountMinor, { sign: true });
  }
}

export function Amount({ row, className }: { row: TransactionRow; className?: string }) {
  return (
    <span
      className={cn(
        "font-medium tabular-nums",
        row.kind === "income" && "text-emerald-700 dark:text-emerald-400",
        (row.kind === "transfer" || row.kind === "adjustment") && "text-muted-foreground",
        className,
      )}
    >
      {amountText(row)}
    </span>
  );
}

export function rowLabel(row: TransactionRow): string {
  if (row.description) return row.description;
  if (row.kind === "transfer") return `Transfer to ${row.toAccountName ?? "account"}`;
  if (row.kind === "adjustment") return "Balance adjustment";
  return row.subcategoryName ?? row.categoryName ?? "Transaction";
}

// "Food & Dining › Snacks", or "Transfer" / "Adjustment" for rows without one.
export function categoryLine(row: TransactionRow): string {
  if (row.kind === "transfer") return "Transfer";
  if (row.kind === "adjustment") return "Adjustment";
  if (!row.categoryName) return "Uncategorised";
  return row.subcategoryName ? `${row.categoryName} › ${row.subcategoryName}` : row.categoryName;
}

export function accountLine(row: TransactionRow): string {
  return row.kind === "transfer" && row.toAccountName ? `${row.accountName} → ${row.toAccountName}` : row.accountName;
}

export function RowIcon({ row }: { row: TransactionRow }) {
  const className = "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-base text-muted-foreground";
  if (row.kind === "transfer") {
    return (
      <span aria-hidden className={className}>
        <ArrowLeftRight className="size-4" />
      </span>
    );
  }
  if (row.kind === "adjustment") {
    return (
      <span aria-hidden className={className}>
        <Scale className="size-4" />
      </span>
    );
  }
  return (
    <span aria-hidden className={className}>
      {row.categoryIcon ?? (row.categoryName ? row.categoryName.charAt(0) : "•")}
    </span>
  );
}

export function RowBadges({ row }: { row: TransactionRow }) {
  if (!row.imported && !row.recurring && row.kind !== "adjustment") return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {row.kind === "adjustment" ? <Badge variant="outline">Adjustment</Badge> : null}
      {row.imported ? <Badge variant="secondary">Imported</Badge> : null}
      {row.recurring ? <Badge variant="secondary">Recurring</Badge> : null}
    </span>
  );
}
