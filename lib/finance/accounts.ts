// Pure logic for the Accounts pages (spec 7): the palette the account dialog
// offers and the card view model built from the shared ledger. No database or
// React here, so the page, the dialog and the tests share it.

import { ACCOUNT_TYPE_VALUES, type AccountType } from "@/lib/finance/constants";
import type { Ledger, LedgerMonth } from "@/lib/finance/ledger";
import { formatMoney, sumMinor } from "@/lib/finance/money";
import { addMonths, compareMonths, formatMonth, type MonthKey } from "@/lib/finance/month";
import { formatIsoDate } from "@/lib/health/dates";

// A short list of emoji for the account icon. An account may also have none,
// in which case its type's icon is used.
export const ACCOUNT_ICONS = ["🏦", "💵", "👛", "💳", "🪙", "🏠", "🚗", "📈", "🎯", "✈️", "🛒", "🎓"] as const;

// Swatches for the account colour. Any #rrggbb is accepted; the dialog just
// offers these.
export const ACCOUNT_COLORS = [
  "#2563eb",
  "#0891b2",
  "#059669",
  "#65a30d",
  "#d97706",
  "#dc2626",
  "#db2777",
  "#7c3aed",
  "#475569",
] as const;

export const SPARKLINE_MONTHS = 6;

export function isAccountType(value: string): value is AccountType {
  return (ACCOUNT_TYPE_VALUES as readonly string[]).includes(value);
}

// One card on the Accounts page.
export type AccountCardData = {
  id: string;
  name: string;
  type: AccountType;
  icon: string | null;
  color: string | null;
  openingBalanceMinor: number;
  openingDate: string | null;
  // The account's earliest transaction (either side), or null. An opening date
  // can't be later than this.
  firstActivityOn: string | null;
  archived: boolean;
  isDefault: boolean;
  // The balance as of today (the current month's closing "so far").
  balance: number;
  // The current month's change: closing − carried forward.
  netChange: number;
  // The last six monthly closings, oldest first, ending with the current one.
  closings: number[];
};

export type AccountsOverview = {
  active: AccountCardData[];
  archived: AccountCardData[];
  // Σ every account's balance, archived included, so it always equals the
  // Overview hero's Remaining for the current month.
  total: number;
  // The total's net change this month.
  totalNetChange: number;
};

type AccountRow = {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  color: string | null;
  openingBalanceMinor: number;
  openingDate: string | null;
  archivedAt: Date | null;
};

function lastMonth(months: readonly LedgerMonth[] | undefined): LedgerMonth | undefined {
  return months?.[months.length - 1];
}

// Cards from the accounts and a ledger that ends at the current month. An
// account the ledger doesn't know (no history yet) reads as ₹0.
export function buildAccountsOverview(
  accounts: readonly AccountRow[],
  ledger: Ledger | null,
  defaultAccountId: string | null,
  firstActivity: Readonly<Record<string, string | null>> = {},
): AccountsOverview {
  const cards: AccountCardData[] = accounts.map((account) => {
    const months = ledger?.byAccount[account.id];
    const current = lastMonth(months);
    return {
      id: account.id,
      name: account.name,
      type: isAccountType(account.type) ? account.type : "other",
      icon: account.icon,
      color: account.color,
      openingBalanceMinor: account.openingBalanceMinor,
      openingDate: account.openingDate,
      firstActivityOn: firstActivity[account.id] ?? null,
      archived: account.archivedAt !== null,
      isDefault: account.id === defaultAccountId,
      balance: current?.closing ?? 0,
      netChange: current ? current.closing - current.opening : 0,
      closings: (months ?? []).slice(-SPARKLINE_MONTHS).map((month) => month.closing),
    };
  });
  const totalNow = lastMonth(ledger?.total);
  return {
    active: cards.filter((card) => !card.archived),
    archived: cards.filter((card) => card.archived),
    total: totalNow ? totalNow.closing : sumMinor(cards.map((card) => card.balance)),
    totalNetChange: totalNow ? totalNow.closing - totalNow.opening : 0,
  };
}

// The new order after dragging `activeId` onto `overId`.
export function moveInOrder(ids: readonly string[], activeId: string, overId: string): string[] {
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return [...ids];
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

// ---------------------------------------------------------------------------
// Opening balances (spec 7 FT-ACCT-02)
// ---------------------------------------------------------------------------

// The opening date may not fall after the account's first transaction, or the
// opening balance would appear after money had already moved. Null = fine.
export function openingDateError(openingDate: string | null, firstActivityOn: string | null): string | null {
  if (!openingDate || !firstActivityOn || openingDate <= firstActivityOn) return null;
  return `Choose a date on or before ${formatIsoDate(firstActivityOn, { withYear: true })}, the account's first transaction.`;
}

export type OpeningSetting = {
  balanceMinor: number;
  // The month the balance starts counting from: the opening date's month, or
  // the first transaction's month when there is no date. Null = no history.
  month: MonthKey | null;
};

// A run of months whose carried-forward figures all move by the same amount.
// `to` is null for "this month and every month after it".
export type OpeningSegment = { from: MonthKey; to: MonthKey | null; deltaMinor: number };

function appliedIn(setting: OpeningSetting, month: MonthKey): number {
  return setting.month !== null && compareMonths(month, setting.month) >= 0 ? setting.balanceMinor : 0;
}

// How changing an account's opening balance and/or date moves the months: the
// opening applies from its month on, so the change is (new − old) from the
// first affected month, with a different amount in between when the date moves.
export function openingImpact(before: OpeningSetting, after: OpeningSetting): OpeningSegment[] {
  const starts = [...new Set([before.month, after.month].filter((month): month is MonthKey => month !== null))].sort(
    compareMonths,
  );
  const segments: OpeningSegment[] = [];
  starts.forEach((from, index) => {
    const deltaMinor = appliedIn(after, from) - appliedIn(before, from);
    const next = starts[index + 1];
    const to = next ? addMonths(next, -1) : null;
    const last = segments[segments.length - 1];
    if (deltaMinor === 0) return;
    if (last && last.to !== null && last.deltaMinor === deltaMinor && addMonths(last.to, 1) === from) {
      last.to = to;
      return;
    }
    segments.push({ from, to, deltaMinor });
  });
  return segments;
}

// "Every month from Aug 2026 onward changes by +₹4,750." Null when nothing
// changes.
export function describeOpeningImpact(segments: readonly OpeningSegment[]): string | null {
  if (segments.length === 0) return null;
  return segments
    .map(({ from, to, deltaMinor }) => {
      const amount = formatMoney(deltaMinor, { sign: true });
      if (to === null) return `Every month from ${formatMonth(from)} onward changes by ${amount}.`;
      return `${from === to ? formatMonth(from) : `${formatMonth(from)} to ${formatMonth(to)}`} changes by ${amount}.`;
    })
    .join(" ");
}

// The month an opening setting starts counting from.
export function openingMonth(openingDate: string | null, firstActivityOn: string | null): MonthKey | null {
  const source = openingDate ?? firstActivityOn;
  return source ? (source.slice(0, 7) as MonthKey) : null;
}
