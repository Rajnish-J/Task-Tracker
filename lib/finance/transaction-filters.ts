// The Transactions page's filter state, kept in the URL (spec 5 FT-TXN-04) so
// it survives a reload and back/forward. Pure: parsing, serialising, day
// grouping and the LIKE escape. No React or database imports.

import { TRANSACTION_KIND_VALUES, type TransactionKind } from "@/lib/finance/constants";
import { monthBounds, parseFinanceMonth, type MonthKey } from "@/lib/finance/month";
import { isIsoDate } from "@/lib/health/dates";

export const MAX_SEARCH_LENGTH = 100;
// A hard stop for a hand-edited URL, well above any real selection.
const MAX_FILTER_IDS = 50;
export const TRANSACTIONS_PAGE_SIZE = 100;

export const FILTER_PARAMS = ["kind", "account", "category", "q", "from", "to", "range"] as const;

// `?range=all`: every transaction ever, newest first. A custom range wins.
export const ALL_TIME_RANGE = "all";
const ALL_TIME_WINDOW = { from: "1900-01-01", to: "9999-12-31" } as const;

export type TransactionFilters = {
  // The window. A custom range replaces the month.
  from: string;
  to: string;
  month: MonthKey;
  isCustomRange: boolean;
  // The window is every date (`?range=all`), not the month.
  isAllTime: boolean;
  kinds: TransactionKind[];
  accountIds: string[];
  categoryIds: string[];
  q: string;
};

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

// "a,b" (or a repeated key) → ids in the shape cuid2 ids have, no repeats.
function idList(value: string | string[] | undefined): string[] {
  const raw = (Array.isArray(value) ? value : [value]).flatMap((part) => (part ?? "").split(","));
  const ids = raw.map((id) => id.trim()).filter((id) => /^[a-z0-9]{1,64}$/.test(id));
  return [...new Set(ids)].slice(0, MAX_FILTER_IDS);
}

export function parseTransactionFilters(params: Params, today: string): TransactionFilters {
  const { month } = parseFinanceMonth(params.month, today);
  const fromParam = first(params.from);
  const toParam = first(params.to);
  const custom =
    isIsoDate(fromParam) && isIsoDate(toParam) && fromParam <= toParam
      ? { from: fromParam, to: toParam }
      : null;
  const allTime = custom === null && first(params.range) === ALL_TIME_RANGE;
  const window = custom ?? (allTime ? ALL_TIME_WINDOW : monthBounds(month));

  const kinds = idListLike(params.kind).filter((kind): kind is TransactionKind =>
    (TRANSACTION_KIND_VALUES as readonly string[]).includes(kind),
  );
  return {
    ...window,
    month,
    isCustomRange: custom !== null,
    isAllTime: allTime,
    kinds: [...new Set(kinds)],
    accountIds: idList(params.account),
    categoryIds: idList(params.category),
    q: (first(params.q) ?? "").trim().slice(0, MAX_SEARCH_LENGTH),
  };
}

function idListLike(value: string | string[] | undefined): string[] {
  return (Array.isArray(value) ? value : [value]).flatMap((part) => (part ?? "").split(",")).map((p) => p.trim());
}

// True when something narrows the window's rows.
export function hasActiveFilters(filters: TransactionFilters): boolean {
  return (
    filters.kinds.length > 0 || filters.accountIds.length > 0 || filters.categoryIds.length > 0 || filters.q !== ""
  );
}

// `%`, `_` and `\` in what the person typed match themselves in ILIKE.
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// A comma-joined URL value, or null (remove the param) when empty.
export function joinParam(values: readonly string[]): string | null {
  return values.length === 0 ? null : values.join(",");
}

export type DayGroup<T> = {
  date: string;
  items: T[];
  incomeMinor: number;
  spentMinor: number;
};

// Rows already ordered newest first → one group per day, with the day's income
// and spent (transfers and adjustments move money, they don't earn or spend).
export function groupByDay<T extends { occurredOn: string; kind: TransactionKind; amountMinor: number }>(
  items: readonly T[],
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    let group = groups[groups.length - 1];
    if (!group || group.date !== item.occurredOn) {
      group = { date: item.occurredOn, items: [], incomeMinor: 0, spentMinor: 0 };
      groups.push(group);
    }
    group.items.push(item);
    if (item.kind === "income") group.incomeMinor += item.amountMinor;
    if (item.kind === "expense") group.spentMinor += item.amountMinor;
  }
  return groups;
}

// The cursor for the next page: the last row's sort key, as the database
// printed it, so no precision is lost on the way through the browser.
export type TransactionCursor = { on: string; at: string | null; created: string; id: string };

export function encodeCursor(cursor: TransactionCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export function decodeCursor(raw: string | undefined | null): TransactionCursor | null {
  if (!raw || raw.length > 500) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof value !== "object" || value === null) return null;
    const c = value as Record<string, unknown>;
    if (
      !isIsoDate(c.on) ||
      typeof c.created !== "string" ||
      typeof c.id !== "string" ||
      !(c.at === null || typeof c.at === "string") ||
      c.created.length > 64 ||
      (typeof c.at === "string" && c.at.length > 64)
    ) {
      return null;
    }
    return { on: c.on, at: c.at as string | null, created: c.created, id: c.id };
  } catch {
    return null;
  }
}

// A query string ("kind=expense&account=a1") → the shape page searchParams
// have, so a server action can re-run parseTransactionFilters on the same
// text the page used.
export function paramsFromSearch(search: string): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of new URLSearchParams(search.slice(0, 2000))) {
    const current = out[key];
    out[key] = current === undefined ? value : Array.isArray(current) ? [...current, value] : [current, value];
  }
  return out;
}

// Page searchParams → a stable query string (keys sorted), used to reset the
// list's client state whenever the filters change.
export function searchFromParams(params: Params): string {
  const query = new URLSearchParams();
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  return query.toString();
}
