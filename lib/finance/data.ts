import { cache } from "react";
import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeSettings } from "@/lib/db/finance-schema";
import { summarise, type Ledger, type MonthSummary } from "@/lib/finance/ledger";
import {
  getAccountBalancesForUser,
  getLedgerForUser,
} from "@/lib/finance/ledger-queries";
import type { MonthKey } from "@/lib/finance/month";
import { getFinanceUserId } from "@/lib/finance/session";

export type FinanceSettings = typeof financeSettings.$inferSelect;
export type FinanceAccount = typeof financeAccounts.$inferSelect;

// Finance read layer. Every loader is scoped to the signed-in user and
// cache()d per request, so a layout and its page share one query.
//
// Balances (spec 3): every page — Overview, Months, Accounts, Reports — reads
// carried-forward, closing and balance values through getLedger /
// getMonthSummary / getAccountBalances, which all go through the one pure
// builder in lib/finance/ledger.ts. Nothing is stored, so an edit to an old
// month shows up in every later month on the next render.

// The user's settings row, or null before first-run setup (spec 11).
export const getFinanceSettings = cache(async (): Promise<FinanceSettings | null> => {
  const userId = await getFinanceUserId();
  const settings = await db.query.financeSettings.findFirst({
    where: eq(financeSettings.userId, userId),
  });
  return settings ?? null;
});

// One of the user's accounts, or null when the id doesn't exist or belongs to
// someone else (the page answers notFound() either way).
export const getFinanceAccount = cache(async (accountId: string): Promise<FinanceAccount | null> => {
  const userId = await getFinanceUserId();
  const account = await db.query.financeAccounts.findFirst({
    where: and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)),
  });
  return account ?? null;
});

// cache() keys on argument identity, so the ledger loader takes primitives:
// the account filter is a sorted, comma-joined string, "*" for every account.
const ALL_ACCOUNTS = "*";

const getLedgerCached = cache(async (from: MonthKey, to: MonthKey, accountKey: string): Promise<Ledger> => {
  const userId = await getFinanceUserId();
  const accountIds =
    accountKey === ALL_ACCOUNTS ? undefined : accountKey === "" ? [] : accountKey.split(",");
  return getLedgerForUser(db, userId, { from, to, accountIds });
});

// The carry-forward ledger for [from, to], per account and in total.
// Archived accounts are included unless accountIds leaves them out.
export function getLedger(range: { from: MonthKey; to: MonthKey; accountIds?: readonly string[] }): Promise<Ledger> {
  const accountKey = range.accountIds ? [...new Set(range.accountIds)].sort().join(",") : ALL_ACCOUNTS;
  return getLedgerCached(range.from, range.to, accountKey);
}

// One month in the UI's words (Carried forward, Available, Spent, Remaining),
// in total and per account. Used by Overview and Months.
export const getMonthSummary = cache(
  async (month: MonthKey): Promise<{ total: MonthSummary; byAccount: Record<string, MonthSummary> }> => {
    const ledger = await getLedger({ from: month, to: month });
    const byAccount: Record<string, MonthSummary> = {};
    for (const [accountId, months] of Object.entries(ledger.byAccount)) {
      byAccount[accountId] = summarise(months[0]);
    }
    return { total: summarise(ledger.total[0]), byAccount };
  },
);

// Each account's balance at the end of `asOf` (YYYY-MM-DD, the user's today
// by default at the call site).
export const getAccountBalances = cache(async (asOf: string): Promise<Record<string, number>> => {
  const userId = await getFinanceUserId();
  return getAccountBalancesForUser(db, userId, asOf);
});
