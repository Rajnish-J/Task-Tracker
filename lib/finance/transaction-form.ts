// Pure helpers for the add / edit transaction dialog (spec 5): what the form
// is allowed to offer, its defaults, and the hint and toast wording. No React
// or database imports, so they are unit-tested.

import { FINANCE_LIMITS, type TransactionKind } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import { compareMonths, currentMonth, formatMonth, isMonthKey, type MonthKey } from "@/lib/finance/month";
import { addDaysIso, addYearsIso, isIsoDate } from "@/lib/health/dates";

// The kinds a person can enter. Adjustments come from "Reconcile balance".
export const ENTRY_KINDS = ["expense", "income", "transfer"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];
export const isEntryKind = (value: unknown): value is EntryKind =>
  typeof value === "string" && (ENTRY_KINDS as readonly string[]).includes(value);

export type FormCategory = {
  id: string;
  kind: "income" | "expense";
  parentId: string | null;
  name: string;
  icon: string | null;
  archived: boolean;
};

export type FormAccount = { id: string; name: string; archived: boolean };

// A past description with its category, newest first, for autocomplete.
export type FormDescription = { categoryId: string | null; description: string };

export type TransactionFormData = {
  accounts: FormAccount[];
  categories: FormCategory[];
  // Rows per category in the last 90 days.
  usage: Record<string, number>;
  descriptions: FormDescription[];
  defaultAccountId: string | null;
};

// Top-level categories of a kind, most used in the last 90 days first, then in
// the user's order (the input order, which the loader sorts). Archived ones
// are left out unless `keepId` is the one a row already uses.
export function categoryChips(
  categories: readonly FormCategory[],
  kind: "income" | "expense",
  usage: Readonly<Record<string, number>>,
  keepId?: string | null,
): FormCategory[] {
  return categories
    .map((category, index) => ({ category, index }))
    .filter(
      ({ category }) =>
        category.kind === kind && category.parentId === null && (!category.archived || category.id === keepId),
    )
    .sort((a, b) => (usage[b.category.id] ?? 0) - (usage[a.category.id] ?? 0) || a.index - b.index)
    .map(({ category }) => category);
}

export function subcategoryChips(
  categories: readonly FormCategory[],
  parentId: string,
  keepId?: string | null,
): FormCategory[] {
  return categories.filter(
    (category) => category.parentId === parentId && (!category.archived || category.id === keepId),
  );
}

// Today, or the 1st of the selected month when that month is in the past.
export function defaultOccurredOn(today: string, selectedMonth: MonthKey | null): string {
  if (selectedMonth && isMonthKey(selectedMonth) && compareMonths(selectedMonth, currentMonth(today)) < 0) {
    return `${selectedMonth}-01`;
  }
  return today;
}

export function yesterdayOf(today: string): string {
  return addDaysIso(today, -1);
}

// The warning under a date in a past month: the change ripples forward.
export function pastMonthHint(occurredOn: string, today: string): string | null {
  const month = occurredOn.slice(0, 7);
  if (!isMonthKey(month) || compareMonths(month, currentMonth(today)) >= 0) return null;
  return `This changes the carried-forward amount for every month after ${formatMonth(month)}.`;
}

// Up to `limit` earlier descriptions that start with, or contain, what was
// typed, for the chosen category first. Case-insensitive, no repeats.
export function suggestDescriptions(
  history: readonly FormDescription[],
  categoryId: string | null,
  typed: string,
  limit = 5,
): string[] {
  const query = typed.trim().toLowerCase();
  const seen = new Set<string>();
  const scored: { text: string; score: number }[] = [];
  history.forEach((entry, index) => {
    const key = entry.description.toLowerCase();
    if (seen.has(key) || key === query) return;
    const at = query === "" ? 0 : key.indexOf(query);
    if (at < 0) return;
    seen.add(key);
    const sameCategory = categoryId !== null && entry.categoryId === categoryId ? 0 : 1;
    scored.push({ text: entry.description, score: sameCategory * 1_000_000 + (at > 0 ? 100_000 : 0) + index });
  });
  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((item) => item.text);
}

const KIND_TOAST: Record<EntryKind, string> = { expense: "Expense", income: "Income", transfer: "Transfer" };

// "Expense ₹180 · Food & Dining › Snacks", "Transfer ₹500 · Bank → Cash".
export function savedToast(
  kind: EntryKind,
  amountMinor: number,
  detail: { category?: string | null; subcategory?: string | null; from?: string | null; to?: string | null },
): string {
  const head = `${KIND_TOAST[kind]} ${formatMoney(amountMinor)}`;
  if (kind === "transfer") return detail.from && detail.to ? `${head} · ${detail.from} → ${detail.to}` : head;
  if (!detail.category) return head;
  return `${head} · ${detail.category}${detail.subcategory ? ` › ${detail.subcategory}` : ""}`;
}

// What switching tabs keeps. Category fields belong to income / expense, the
// second account to transfers; a category of the other kind can't carry over.
export function isCategoryKind(kind: TransactionKind): kind is "income" | "expense" {
  return kind === "income" || kind === "expense";
}

// ---------------------------------------------------------------------------
// ?add= deep links (spec 5 FT-TXN-03)
// ---------------------------------------------------------------------------

export const ADD_PARAM_KEYS = ["add", "account", "category", "date"] as const;

export type AddLink = {
  kind: EntryKind;
  accountId?: string;
  categoryId?: string;
  occurredOn?: string;
};

type ParamReader = { get(name: string): string | null };

// `?add=expense|income|transfer`, with optional `account=<id>`,
// `category=<id>` and `date=YYYY-MM-DD` prefills. Null when `add` is missing
// or unknown (the caller then just strips it). Prefills that don't match the
// user's data (an unknown or archived account, a category of another kind, a
// bad or future date) are dropped rather than blocking the dialog.
export function parseAddLink(
  params: ParamReader,
  data: Pick<TransactionFormData, "accounts" | "categories">,
  today: string,
): AddLink | null {
  const add = params.get("add");
  if (!isEntryKind(add)) return null;
  const link: AddLink = { kind: add };

  const accountId = params.get("account");
  if (accountId && data.accounts.some((account) => account.id === accountId && !account.archived)) {
    link.accountId = accountId;
  }
  const categoryId = params.get("category");
  if (categoryId && add !== "transfer") {
    const category = data.categories.find((c) => c.id === categoryId);
    if (category && !category.archived && category.parentId === null && category.kind === add) {
      link.categoryId = categoryId;
    }
  }
  const date = params.get("date");
  if (date && isIsoDate(date) && date <= today && date >= addYearsIso(today, -FINANCE_LIMITS.maxYearsBack)) {
    link.occurredOn = date;
  }
  return link;
}
