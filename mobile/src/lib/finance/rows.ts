import { formatDayMonth } from "@/lib/finance/month";
import { formatMoney } from "@/lib/finance/money";

import type { TransactionListItem } from "./types";

// Signed amount as the web shows it: income green "+", expense "−", transfers plain.
export function amountText(item: Pick<TransactionListItem, "kind" | "amountMinor">): string {
  switch (item.kind) {
    case "income": return formatMoney(item.amountMinor, { sign: true });
    case "expense": return formatMoney(-item.amountMinor);
    case "transfer": return formatMoney(item.amountMinor);
    case "adjustment": return formatMoney(item.amountMinor, { sign: true });
  }
}

export function rowLabel(item: TransactionListItem): string {
  if (item.description) return item.description;
  if (item.kind === "transfer") return `Transfer to ${item.toAccountName ?? "account"}`;
  if (item.kind === "adjustment") return "Balance adjustment";
  return item.categoryName ?? "Transaction";
}

export function rowSubtitle(item: TransactionListItem): string {
  const where = item.kind === "transfer" ? `${item.accountName} → ${item.toAccountName ?? ""}` : item.accountName;
  return `${formatDayMonth(item.occurredOn)} · ${where}`;
}

export const rowIcon = (item: TransactionListItem): string =>
  item.kind === "transfer" ? "⇄" : item.kind === "adjustment" ? "⚖" : (item.categoryIcon ?? (item.categoryName ? item.categoryName.charAt(0) : "•"));
