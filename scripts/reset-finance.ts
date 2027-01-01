// Starts one user's finance tracker again from a given month: deletes every
// transaction, recurring occurrence, budget and import record, and sets every
// account to a zero opening balance on the 1st of that month. Accounts,
// categories, import category mappings, settings and recurring rules stay;
// rules that started earlier now start in that month, so nothing older is due.
//
// It can't be undone. Without --apply it only prints what it would change.
//
//   npm run db:finance:reset -- --email you@example.com [--month 2027-01] [--apply]
import "./use-admin-db";
import { and, count, eq, lt } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeBudgets,
  financeCategories,
  financeCategoryMappings,
  financeImportBatches,
  financeRecurringOccurrences,
  financeRecurringRules,
  financeTransactions,
  user,
} from "@/lib/db/schema";
import { lockUserLedger, type Tx } from "@/lib/finance/mutations";
import { userCipher } from "@/lib/security/cipher";

const TABLES = {
  transactions: financeTransactions,
  occurrences: financeRecurringOccurrences,
  budgets: financeBudgets,
  imports: financeImportBatches,
  accounts: financeAccounts,
  rules: financeRecurringRules,
  categories: financeCategories,
  mappings: financeCategoryMappings,
};
type Counts = Record<keyof typeof TABLES, number>;

async function countRows(executor: typeof db | Tx, userId: string): Promise<Counts> {
  const counts = {} as Counts;
  for (const [name, table] of Object.entries(TABLES)) {
    const [row] = await executor.select({ n: count() }).from(table).where(eq(table.userId, userId));
    counts[name as keyof Counts] = Number(row.n);
  }
  return counts;
}

function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const email = option("email");
  const now = new Date();
  const month = option("month") ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (!email) throw new Error("Pass the account to reset with --email.");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("--month must look like 2027-01.");
  const firstDay = `${month}-01`;

  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!owner) throw new Error("No user has that email.");
  const userId = owner.id;

  const before = await countRows(db, userId);
  console.log("Before:", before);
  if (!process.argv.includes("--apply")) {
    console.log(`Dry run, nothing changed. --apply would restart this account from ${firstDay}.`);
    return;
  }

  const cipher = await userCipher(userId);
  const after = await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const kept = await countRows(tx, userId);
    await tx.delete(financeTransactions).where(eq(financeTransactions.userId, userId));
    await tx.delete(financeRecurringOccurrences).where(eq(financeRecurringOccurrences.userId, userId));
    await tx.delete(financeBudgets).where(eq(financeBudgets.userId, userId));
    await tx.delete(financeImportBatches).where(eq(financeImportBatches.userId, userId));
    await tx
      .update(financeAccounts)
      .set({
        openingBalanceMinor: 0,
        openingBalanceMinorEnc: cipher.number("FinanceAccount", "openingBalanceMinor", 0),
        openingDate: firstDay,
      })
      .where(eq(financeAccounts.userId, userId));
    // A rule that already ended is left alone: its end can't precede its start.
    const rules = await tx
      .select({ id: financeRecurringRules.id, endMonth: financeRecurringRules.endMonth })
      .from(financeRecurringRules)
      .where(and(eq(financeRecurringRules.userId, userId), lt(financeRecurringRules.startMonth, firstDay)));
    for (const rule of rules) {
      if (rule.endMonth && rule.endMonth < firstDay) continue;
      await tx.update(financeRecurringRules).set({ startMonth: firstDay }).where(eq(financeRecurringRules.id, rule.id));
    }

    const result = await countRows(tx, userId);
    const balances = await tx
      .select({ opening: financeAccounts.openingBalanceMinor })
      .from(financeAccounts)
      .where(eq(financeAccounts.userId, userId));
    const cleared = result.transactions + result.occurrences + result.budgets + result.imports === 0;
    const same = (["accounts", "rules", "categories", "mappings"] as const).every((key) => result[key] === kept[key]);
    // Throwing rolls everything back.
    if (!cleared || !same || balances.some((row) => row.opening !== 0)) {
      throw new Error(`Unexpected result, rolled back: ${JSON.stringify(result)}`);
    }
    return result;
  });
  console.log("After:", after);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
