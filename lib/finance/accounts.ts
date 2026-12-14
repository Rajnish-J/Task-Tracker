// Pure logic for the Accounts pages (spec 7): the palette the account dialog
// offers and the card view model built from the shared ledger. No database or
// React here, so the page, the dialog and the tests share it.

import { ACCOUNT_TYPE_VALUES, type AccountType } from "@/lib/finance/constants";
import type { Ledger, LedgerMonth } from "@/lib/finance/ledger";
import { sumMinor } from "@/lib/finance/money";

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
