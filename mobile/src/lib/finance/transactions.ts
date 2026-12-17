import { transactionSchema, bulkUpdateTransactionsSchema } from "@/lib/finance/schemas";
import { minorToInput, type EntryKind } from "@/lib/finance/transaction-form";
import type { MonthKey } from "@/lib/finance/month";
import type { TransactionKind } from "@/lib/finance/constants";

import { fieldErrors } from "~/lib/ui/forms";

import type { TransactionRow } from "./types";

export type TxFilters = { month: MonthKey; allTime: boolean; kinds: TransactionKind[]; accountIds: string[]; categoryIds: string[]; q: string };

// The web's query string for the same filters (see parseTransactionFilters).
export function filterQuery(f: TxFilters): Record<string, string> {
  const out: Record<string, string> = f.allTime ? { range: "all" } : { month: f.month };
  if (f.kinds.length) out.kind = f.kinds.join(",");
  if (f.accountIds.length) out.account = f.accountIds.join(",");
  if (f.categoryIds.length) out.category = f.categoryIds.join(",");
  if (f.q.trim()) out.q = f.q.trim();
  return out;
}

export const activeFilterCount = (f: TxFilters) => f.kinds.length + f.accountIds.length + f.categoryIds.length + (f.q.trim() ? 1 : 0);

export type TxForm = {
  kind: EntryKind; amount: string; occurredOn: string; accountId: string; toAccountId: string;
  categoryId: string; subcategoryId: string; description: string;
};

export const emptyForm = (occurredOn: string, accountId: string): TxForm => ({
  kind: "expense", amount: "", occurredOn, accountId, toAccountId: "", categoryId: "", subcategoryId: "", description: "",
});

// Edit starts from the row; repeat starts from it too but dated today (a new entry).
export function formFromRow(row: TransactionRow, occurredOn = row.occurredOn): TxForm {
  const kind: EntryKind = row.kind === "income" || row.kind === "transfer" ? row.kind : "expense";
  return {
    kind, amount: minorToInput(row.amountMinor), occurredOn, accountId: row.accountId, toAccountId: row.toAccountId ?? "",
    categoryId: row.categoryId ?? "", subcategoryId: row.subcategoryId ?? "", description: row.description ?? "",
  };
}

// The body POST/PATCH /finance/transactions take: only the fields the kind uses.
export function formBody(f: TxForm) {
  const base = { kind: f.kind, amount: f.amount, occurredOn: f.occurredOn, accountId: f.accountId, description: f.description };
  if (f.kind === "transfer") return { ...base, toAccountId: f.toAccountId };
  return { ...base, categoryId: f.categoryId, ...(f.subcategoryId ? { subcategoryId: f.subcategoryId } : {}) };
}

export function validateForm(f: TxForm, today: string): Record<string, string> {
  return fieldErrors(transactionSchema(today), formBody(f)).errors;
}

export const validateBulk = (ids: string[], change: { categoryId?: string; accountId?: string }) =>
  fieldErrors(bulkUpdateTransactionsSchema, { ids, ...change }).errors;

// Day header: "Sat 28 Nov".
export function dayHeading(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${Number(date.slice(8, 10))} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]}`;
}

export type ListItem = { type: "day"; date: string; incomeMinor: number; spentMinor: number } | { type: "row"; row: TransactionRow };

// Rows are newest day first; each day gets a header carrying its income and spent.
export function withDayHeaders(rows: readonly TransactionRow[]): ListItem[] {
  const out: ListItem[] = [];
  let head: Extract<ListItem, { type: "day" }> | null = null;
  for (const row of rows) {
    if (!head || head.date !== row.occurredOn) {
      head = { type: "day", date: row.occurredOn, incomeMinor: 0, spentMinor: 0 };
      out.push(head);
    }
    if (row.kind === "income") head.incomeMinor += row.amountMinor;
    if (row.kind === "expense") head.spentMinor += row.amountMinor;
    out.push({ type: "row", row });
  }
  return out;
}
