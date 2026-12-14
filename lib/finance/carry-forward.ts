// "Where did this carried-forward come from?" (spec 6 FT-MONTH-03). Pure: the
// data layer hands over two adjacent ledger months and the accounts, and this
// builds the explanation the popover shows. The figures add up exactly:
//
//   carried forward = previous closing + opening balances that start this month
//   previous closing = previous opening + income − spent ± transfers ± adjustments

import type { LedgerMonth } from "@/lib/finance/ledger";
import type { MonthKey } from "@/lib/finance/month";

export type CarryForwardAccount = {
  id: string;
  name: string;
  archived: boolean;
  // The month the opening balance applies from (null: from the very start).
  openingMonth: MonthKey | null;
  openingDate: string | null;
  openingBalanceMinor: number;
};

export type CarryForwardAdjustment = { date: string; amountMinor: number; accountName: string };

export type CarryForwardExplanation = {
  // The month whose "Carried forward" this explains.
  month: MonthKey;
  carriedMinor: number;
  // The month before, as an equation; null in the first month of history.
  previous: {
    month: MonthKey;
    openingMinor: number;
    incomeMinor: number;
    spentMinor: number;
    // transfersIn − transfersOut: 0 across all accounts, non-zero for one.
    transfersNetMinor: number;
    adjustmentsMinor: number;
    closingMinor: number;
  } | null;
  // Opening balances that begin in this month (all of them in the first month).
  startingBalances: { accountName: string; amountMinor: number; date: string | null }[];
  startingTotalMinor: number;
  // Each account's share of the carried-forward value (non-zero only).
  accounts: { id: string; name: string; archived: boolean; carriedMinor: number }[];
  // Adjustments dated in the previous month, which are part of its closing.
  adjustments: CarryForwardAdjustment[];
};

export function explainCarryForward(input: {
  month: MonthKey;
  // The previous ledger month (total), or null for the first month.
  previous: LedgerMonth | null;
  current: LedgerMonth;
  // The accounts' carried-forward into this month: byAccount[id].opening.
  accountOpenings: Readonly<Record<string, number>>;
  accounts: readonly CarryForwardAccount[];
  adjustments: readonly CarryForwardAdjustment[];
}): CarryForwardExplanation {
  const { month, previous, current } = input;
  const previousClosing = previous?.closing ?? 0;
  const startingTotalMinor = current.opening - previousClosing;

  const startingBalances = input.accounts
    .filter(
      (account) =>
        account.openingBalanceMinor !== 0 &&
        (account.openingMonth === month || (account.openingMonth === null && previous === null)),
    )
    .map((account) => ({
      accountName: account.name,
      amountMinor: account.openingBalanceMinor,
      date: account.openingDate,
    }));

  return {
    month,
    carriedMinor: current.opening,
    previous: previous
      ? {
          month: previous.month,
          openingMinor: previous.opening,
          incomeMinor: previous.income,
          spentMinor: previous.expense,
          transfersNetMinor: previous.transfersIn - previous.transfersOut,
          adjustmentsMinor: previous.adjustments,
          closingMinor: previous.closing,
        }
      : null,
    startingBalances,
    startingTotalMinor,
    accounts: input.accounts
      .map((account) => ({
        id: account.id,
        name: account.name,
        archived: account.archived,
        carriedMinor: input.accountOpenings[account.id] ?? 0,
      }))
      .filter((account) => account.carriedMinor !== 0),
    adjustments: [...input.adjustments],
  };
}
