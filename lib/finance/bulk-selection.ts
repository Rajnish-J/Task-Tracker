// Pure rules for selecting several transactions at once (spec 5 FT-TXN-06):
// shift-click ranges, what a bulk category change may apply to, and the limits.

import type { TransactionKind } from "@/lib/finance/constants";

// The server takes 1 to 200 ids per call.
export const MAX_BULK = 200;
// Deleting more than this many at once asks first.
export const BULK_CONFIRM_ABOVE = 10;

// Every id from `fromId` to `toId` in list order, inclusive and in either
// direction. A missing end falls back to just `toId`.
export function selectionRange(ids: readonly string[], fromId: string | null, toId: string): string[] {
  const to = ids.indexOf(toId);
  const from = fromId === null ? -1 : ids.indexOf(fromId);
  if (to < 0) return [];
  if (from < 0) return [toId];
  const [start, end] = from <= to ? [from, to] : [to, from];
  return ids.slice(start, end + 1);
}

// The category kind a selection can be re-categorised into: "expense" when
// every selected row is an expense, "income" when every one is income, else
// null (a mix, a transfer or an adjustment has no single category kind).
export function bulkCategoryKind(kinds: readonly TransactionKind[]): "income" | "expense" | null {
  if (kinds.length === 0) return null;
  if (kinds.every((kind) => kind === "expense")) return "expense";
  if (kinds.every((kind) => kind === "income")) return "income";
  return null;
}

export function needsDeleteConfirm(count: number): boolean {
  return count > BULK_CONFIRM_ABOVE;
}
