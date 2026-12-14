import { cache } from "react";
import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeSettings } from "@/lib/db/finance-schema";
import { getFinanceUserId } from "@/lib/finance/session";

export type FinanceSettings = typeof financeSettings.$inferSelect;
export type FinanceAccount = typeof financeAccounts.$inferSelect;

// Finance read layer. Every loader is scoped to the signed-in user and
// cache()d per request, so a layout and its page share one query. Spec 3
// adds the ledger loaders.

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
