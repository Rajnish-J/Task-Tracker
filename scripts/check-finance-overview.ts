// Checks the Overview's data layer against a live database (finance spec 4):
//   - budgets resolve default vs month override, roll subcategory spend up
//     to the parent and list unbudgeted spend separately;
//   - the recent list is the month's newest rows, capped at the limit;
//   - the account strip's total equals the hero's Remaining (shared ledger);
//   - due recurring items list missed months, and post / skip are idempotent:
//     concurrent posts of one (rule, month) create exactly one transaction;
//   - every read is scoped to the user.
// Works inside one temporary user (finance-overview-<id>@example.invalid)
// whose rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:overview   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeBudgets,
  financeCategories,
  financeRecurringOccurrences,
  financeRecurringRules,
  financeTransactions,
  user,
} from "@/lib/db/schema";
import { getBudgetsForUser } from "@/lib/finance/budget-queries";
import { summarise } from "@/lib/finance/ledger";
import { getAccountBalancesForUser, getLedgerForUser } from "@/lib/finance/ledger-queries";
import { postOccurrenceCore, skipOccurrenceCore } from "@/lib/finance/mutations";
import { buildAccountStrip } from "@/lib/finance/overview";
import { getDueRecurringForUser } from "@/lib/finance/recurring-queries";
import { getRecentTransactionsForUser } from "@/lib/finance/transaction-queries";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const TODAY = "2026-12-14";
const rejects = (fn: () => Promise<unknown>) => fn().then(() => false, () => true);

async function run(userId: string) {
  const [food, snacks, transport, salary] = await db
    .insert(financeCategories)
    .values([
      { userId, kind: "expense", name: "Food", nameNormalized: "food", icon: "🍔" },
      { userId, kind: "expense", name: "Snacks", nameNormalized: "snacks" },
      { userId, kind: "expense", name: "Transport", nameNormalized: "transport" },
      { userId, kind: "income", name: "Salary", nameNormalized: "salary" },
    ])
    .returning();
  await db.update(financeCategories).set({ parentId: food.id }).where(eq(financeCategories.id, snacks.id));

  const [bank, cash] = await db
    .insert(financeAccounts)
    .values([
      { userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 2_000_00, openingDate: "2026-10-01" },
      { userId, name: "Cash", nameNormalized: "cash", type: "cash", openingBalanceMinor: 500_00, openingDate: "2026-10-01" },
    ])
    .returning();

  const txn = (
    kind: "income" | "expense",
    accountId: string,
    categoryId: string,
    amountMinor: number,
    occurredOn: string,
    subcategoryId?: string,
  ) => ({ userId, kind, accountId, categoryId, subcategoryId: subcategoryId ?? null, amountMinor, occurredOn });

  await db.insert(financeTransactions).values([
    txn("income", bank.id, salary.id, 10_000_00, "2026-12-01"),
    txn("expense", bank.id, food.id, 5_000_00, "2026-12-02"),
    txn("expense", cash.id, food.id, 1_000_00, "2026-12-03", snacks.id),
    txn("expense", bank.id, transport.id, 300_00, "2026-12-04"),
    txn("expense", bank.id, food.id, 200_00, "2026-11-20"),
  ]);
  // Ten more December rows, to prove the recent list stops at the limit.
  await db.insert(financeTransactions).values(
    Array.from({ length: 10 }, (_, i) => txn("expense", cash.id, transport.id, 10_00 + i, `2026-12-${String(5 + (i % 8)).padStart(2, "0")}`)),
  );

  // --- Budgets ---------------------------------------------------------------
  await db.insert(financeBudgets).values([
    { userId, categoryId: food.id, month: null, amountMinor: 8_000_00 },
    { userId, categoryId: food.id, month: "2026-12-01", amountMinor: 12_000_00 },
  ]);
  const december = await getBudgetsForUser(db, userId, "2026-12");
  const decFood = december.budgets.find((b) => b.categoryId === food.id);
  report(decFood?.budgetMinor === 12_000_00 && decFood.source === "override", "the December override beats the default");
  report(decFood?.spentMinor === 6_000_00, "food spend includes the subcategory", `spent ${decFood?.spentMinor}`);
  report(decFood?.pct === 50 && decFood.remainingMinor === 6_000_00, "pct and remaining follow from the budget");
  report(
    december.unbudgeted.some((u) => u.categoryId === transport.id),
    "transport spend with no budget is listed as unbudgeted",
  );
  const november = await getBudgetsForUser(db, userId, "2026-11");
  report(
    november.budgets[0]?.budgetMinor === 8_000_00 && november.budgets[0].source === "default",
    "November falls back to the ₹8,000 default",
  );
  await db.delete(financeBudgets).where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.month, "2026-12-01")));
  const cleared = await getBudgetsForUser(db, userId, "2026-12");
  report(cleared.budgets[0]?.budgetMinor === 8_000_00, "clearing the override reverts December to the default");

  // --- Recent ----------------------------------------------------------------
  const recent = await getRecentTransactionsForUser(db, userId, "2026-12", 8);
  report(recent.length === 8, "the recent list is capped at 8", `got ${recent.length}`);
  report(
    recent.every((row, i) => i === 0 || recent[i - 1].occurredOn >= row.occurredOn),
    "the recent list is newest day first",
  );
  report(recent.every((row) => row.occurredOn.startsWith("2026-12")), "the recent list stays inside the month");

  // --- Strip total = hero Remaining -------------------------------------------
  const ledger = await getLedgerForUser(db, userId, { from: "2026-12", to: "2026-12", currentMonth: "2026-12" });
  const hero = summarise(ledger.total[0]);
  const byAccount = Object.fromEntries(
    Object.entries(ledger.byAccount).map(([id, months]) => [id, summarise(months[0])]),
  );
  const accounts = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  const strip = buildAccountStrip(accounts, byAccount);
  report(strip.total === hero.remaining, "Σ account balances equals the hero's Remaining", `${strip.total} vs ${hero.remaining}`);
  const balances = await getAccountBalancesForUser(db, userId, "2026-12-31");
  report(
    strip.items.every((item) => balances[item.id] === item.balance),
    "each strip balance equals the account's balance",
  );

  // --- Due recurring -----------------------------------------------------------
  const [rule] = await db
    .insert(financeRecurringRules)
    .values({
      userId,
      kind: "expense",
      accountId: bank.id,
      categoryId: transport.id,
      amountMinor: 119_00,
      description: "Spotify",
      dayOfMonth: 5,
      startMonth: "2026-10-01",
      mode: "confirm",
    })
    .returning();
  const due = await getDueRecurringForUser(db, userId, TODAY);
  report(
    due.items.map((item) => item.month).join(",") === "2026-10,2026-11,2026-12",
    "missed months are due along with the current one",
    due.items.map((item) => item.month).join(","),
  );

  const posted = await Promise.allSettled([
    postOccurrenceCore(userId, { ruleId: rule.id, month: "2026-12" }, TODAY),
    postOccurrenceCore(userId, { ruleId: rule.id, month: "2026-12" }, TODAY),
    postOccurrenceCore(userId, { ruleId: rule.id, month: "2026-12" }, TODAY),
  ]);
  const posts = await db
    .select()
    .from(financeTransactions)
    .where(and(eq(financeTransactions.userId, userId), eq(financeTransactions.recurringRuleId, rule.id)));
  report(
    posted.filter((p) => p.status === "fulfilled").length === 1 && posts.length === 1,
    "three concurrent posts of one item create exactly one transaction",
    `${posts.length} transaction(s)`,
  );
  report(posts[0]?.occurredOn === "2026-12-05" && posts[0].amountMinor === 119_00, "it is dated on the due day at the rule's amount");

  const overridden = await postOccurrenceCore(userId, { ruleId: rule.id, month: "2026-11", amountMinor: 129_00 }, TODAY);
  report(overridden.amountMinor === 129_00 && overridden.occurredOn === "2026-11-05", "an amount override applies to that month only");
  await skipOccurrenceCore(userId, { ruleId: rule.id, month: "2026-10" }, TODAY);
  const occurrences = await db
    .select()
    .from(financeRecurringOccurrences)
    .where(eq(financeRecurringOccurrences.ruleId, rule.id));
  report(
    occurrences.map((o) => o.status).sort().join() === "posted,posted,skipped",
    "skipping records a skipped occurrence next to the two posted ones",
  );
  const after = await getDueRecurringForUser(db, userId, TODAY);
  report(after.items.length === 0, "nothing is due once every month is posted or skipped");
  report(await rejects(() => skipOccurrenceCore(userId, { ruleId: rule.id, month: "2026-10" }, TODAY)), "skipping twice is rejected");
  report(
    await rejects(() => postOccurrenceCore(userId, { ruleId: rule.id, month: "2027-01" }, TODAY)),
    "a future month can't be posted",
  );

  await db.update(financeRecurringRules).set({ pausedAt: new Date() }).where(eq(financeRecurringRules.id, rule.id));
  report(
    await rejects(() => postOccurrenceCore(userId, { ruleId: rule.id, month: "2026-12" }, TODAY)),
    "a paused rule can't be posted",
  );

  // --- Ownership ---------------------------------------------------------------
  const stranger = `finance-overview-nobody-${createId()}`;
  report(await rejects(() => skipOccurrenceCore(stranger, { ruleId: rule.id, month: "2026-12" }, TODAY)), "another user can't act on this rule");
  report((await getBudgetsForUser(db, stranger, "2026-12")).budgets.length === 0, "another user sees none of these budgets");
  report((await getRecentTransactionsForUser(db, stranger, "2026-12", 8)).length === 0, "another user sees none of these transactions");
  report((await getDueRecurringForUser(db, stranger, TODAY)).ruleCount === 0, "another user sees none of these rules");
}

async function main() {
  const userId = `finance-overview-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance overview check", email: `${userId}@example.invalid` });
  try {
    await run(userId);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
  }
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
