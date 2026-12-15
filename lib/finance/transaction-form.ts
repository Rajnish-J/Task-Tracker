// Pure helpers for the add / edit transaction dialog (spec 5): what the form
// is allowed to offer, its defaults, and the hint and toast wording. No React
// or database imports, so they are unit-tested.

import { FINANCE_LIMITS, type TransactionKind } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import { addMonths, compareMonths, currentMonth, formatMonth, isMonthKey, type MonthKey } from "@/lib/finance/month";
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

// A description + category + amount the user logs again and again.
export type RecentCombo = {
  kind: "income" | "expense";
  amountMinor: number;
  categoryId: string;
  subcategoryId: string | null;
  description: string | null;
  // The account the latest of these used.
  accountId: string;
  count: number;
};

export type TransactionFormData = {
  accounts: FormAccount[];
  categories: FormCategory[];
  // Rows per category in the last 90 days.
  usage: Record<string, number>;
  descriptions: FormDescription[];
  // Up to 6 most frequent combinations of the last 60 days.
  recent: RecentCombo[];
  defaultAccountId: string | null;
  // The current month's budgets by category, for the budget hint (spec 8
  // FT-BUDGET-03). `month` is that month, so the form only hints for dates in it.
  budgets: { month: MonthKey; byCategory: Record<string, { budgetMinor: number; spentMinor: number }> };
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

// ---------------------------------------------------------------------------
// Editing (spec 5 FT-TXN-05)
// ---------------------------------------------------------------------------

// Paise → the text an amount field shows: 18000 → "180", 18050 → "180.50",
// −25050 → "-250.50".
export function minorToInput(minor: number): string {
  const abs = Math.abs(minor);
  const rupees = Math.trunc(abs / 100);
  const paise = abs % 100;
  return `${minor < 0 ? "-" : ""}${rupees}${paise === 0 ? "" : `.${String(paise).padStart(2, "0")}`}`;
}

// What a row does to the total balance across accounts: income adds, expense
// subtracts, an adjustment is signed and a transfer moves money between
// accounts without changing the total.
export function totalEffectMinor(kind: TransactionKind, amountMinor: number): number {
  switch (kind) {
    case "income":
      return amountMinor;
    case "expense":
      return -amountMinor;
    case "adjustment":
      return amountMinor;
    case "transfer":
      return 0;
  }
}

export type EditedFields = { occurredOn: string; kind: TransactionKind; amountMinor: number };

export type CarryForwardImpact = {
  // The first month whose carried-forward amount changes.
  month: MonthKey;
  deltaMinor: number;
  // The change also reaches the months after `month`, up to the current one.
  laterMonths: boolean;
};

// How saving this edit moves the carried-forward amount (spec 3: nothing is
// stored, each month opens with the previous month's closing). A row counts
// towards the months after its own, so the first month to change is the one
// after the earlier of the two dates. Null when nothing carries differently,
// e.g. the edit stays inside the current month, or only moves a transfer.
export function carryForwardImpact(
  before: EditedFields,
  after: EditedFields,
  today: string,
): CarryForwardImpact | null {
  const beforeMonth = before.occurredOn.slice(0, 7);
  const afterMonth = after.occurredOn.slice(0, 7);
  if (!isMonthKey(beforeMonth) || !isMonthKey(afterMonth)) return null;
  const effectBefore = totalEffectMinor(before.kind, before.amountMinor);
  const effectAfter = totalEffectMinor(after.kind, after.amountMinor);
  const last = currentMonth(today);
  const first = compareMonths(beforeMonth, afterMonth) <= 0 ? beforeMonth : afterMonth;
  const deltaInto = (month: MonthKey) =>
    (compareMonths(afterMonth, month) < 0 ? effectAfter : 0) - (compareMonths(beforeMonth, month) < 0 ? effectBefore : 0);

  let month = addMonths(first, 1);
  while (compareMonths(month, last) <= 0) {
    const deltaMinor = deltaInto(month);
    if (deltaMinor !== 0) return { month, deltaMinor, laterMonths: compareMonths(month, last) < 0 };
    month = addMonths(month, 1);
  }
  return null;
}

export function impactMessage(impact: CarryForwardImpact): string {
  const change = formatMoney(impact.deltaMinor, { sign: true });
  return `Carried forward into ${formatMonth(impact.month)} will change by ${change}${
    impact.laterMonths ? ", and every month after it" : ""
  }.`;
}

// ---------------------------------------------------------------------------
// Repeating (spec 5 FT-TXN-07)
// ---------------------------------------------------------------------------

export const RECENT_DAYS = 60;
export const RECENT_LIMIT = 6;

// The chips offered at the top of the add dialog: combinations whose category
// still exists and isn't archived, so one tap always makes a savable form.
export function usableRecent(
  recent: readonly RecentCombo[],
  categories: readonly FormCategory[],
): RecentCombo[] {
  return recent.filter((combo) => {
    const category = categories.find((c) => c.id === combo.categoryId);
    if (!category || category.archived || category.kind !== combo.kind) return false;
    if (combo.subcategoryId === null) return true;
    const sub = categories.find((c) => c.id === combo.subcategoryId);
    return !!sub && !sub.archived && sub.parentId === combo.categoryId;
  });
}

// "Egg ₹206", or the category's name when there's no description.
export function recentLabel(combo: RecentCombo, categories: readonly FormCategory[]): string {
  const name =
    combo.description ??
    categories.find((c) => c.id === (combo.subcategoryId ?? combo.categoryId))?.name ??
    "Transaction";
  return `${name} ${formatMoney(combo.amountMinor)}`;
}
