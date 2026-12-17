// Verifies the finance schema on a live database (finance spec 1, FT-DB-07):
// every CHECK, uniqueness, FK restrict / cascade / set-null behaviour, the
// default category seed, relational queries and index use.
// Works inside two temporary users (finance-verify-<id>@example.invalid) whose
// rows all cascade away; both are deleted in `finally` even when a check fails.
// Also confirms that existing user/Project/Task row counts are unchanged.
//
// Run with:  npm run db:finance:verify   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeBudgets,
  financeCategories,
  financeCategoryMappings,
  financeImportBatches,
  financeRecurringOccurrences,
  financeRecurringRules,
  financeSettings,
  financeTransactions,
  projects,
  tasks,
  user,
} from "@/lib/db/schema";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { categoryKey, seedDefaultCategories } from "@/lib/finance/default-categories";
import { normalizeFinanceName } from "@/lib/finance/text";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}

// 23514 = check_violation, 23505 = unique_violation,
// 23001 = restrict_violation (ON DELETE RESTRICT; NO ACTION would raise 23503).
async function expectReject(label: string, code: "23514" | "23505" | "23001", run: () => Promise<unknown>) {
  try {
    await run();
    report(false, label, "was accepted");
  } catch (err) {
    const actual = pgCode(err);
    report(actual === code, label, actual === code ? `rejected (${code})` : `unexpected error ${actual}: ${String(err)}`);
  }
}

async function countFor(userId: string) {
  const counts = await Promise.all([
    db.$count(financeSettings, eq(financeSettings.userId, userId)),
    db.$count(financeAccounts, eq(financeAccounts.userId, userId)),
    db.$count(financeCategories, eq(financeCategories.userId, userId)),
    db.$count(financeTransactions, eq(financeTransactions.userId, userId)),
    db.$count(financeBudgets, eq(financeBudgets.userId, userId)),
    db.$count(financeRecurringRules, eq(financeRecurringRules.userId, userId)),
    db.$count(financeRecurringOccurrences, eq(financeRecurringOccurrences.userId, userId)),
    db.$count(financeImportBatches, eq(financeImportBatches.userId, userId)),
    db.$count(financeCategoryMappings, eq(financeCategoryMappings.userId, userId)),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
}

function account(userId: string, name: string, type = "bank") {
  return { userId, name, nameNormalized: normalizeFinanceName(name), type };
}

async function run(userId: string, otherUserId: string) {
  // --- Default category seed -----------------------------------------------
  const ids = await db.transaction((tx) => seedDefaultCategories(tx, userId));
  const seeded = await db.$count(financeCategories, eq(financeCategories.userId, userId));
  const again = await db.transaction((tx) => seedDefaultCategories(tx, userId));
  report(
    seeded > 0 && (await db.$count(financeCategories, eq(financeCategories.userId, userId))) === seeded,
    "seeding default categories twice creates no duplicates",
    `${seeded} rows`,
  );
  report(again.size === ids.size && ids.size === seeded, "seed returns a key for every category");

  const food = ids.get(categoryKey("expense", "Food & Dining"))!;
  const snacks = ids.get(categoryKey("expense", "Food & Dining", "Snacks"))!;
  const salary = ids.get(categoryKey("income", "Salary"))!;
  const otherExpense = ids.get(categoryKey("expense", "Other"));
  const otherIncome = ids.get(categoryKey("income", "Other income"));
  report(Boolean(food && snacks && salary && otherExpense && otherIncome), "seeded keys resolve to ids");

  // The same name may exist once per kind.
  const [incomeOther] = await db
    .insert(financeCategories)
    .values({ userId, kind: "income", name: "Other", nameNormalized: "other" })
    .returning();
  report(Boolean(incomeOther), '"Other" may exist as both income and expense');
  await expectReject("duplicate top-level category (emoji / case variant) rejected", "23505", () =>
    db.insert(financeCategories).values({
      userId,
      kind: "expense",
      name: "📦 OTHER",
      nameNormalized: normalizeFinanceName("📦 OTHER"),
    }),
  );
  await expectReject("unknown category kind rejected", "23514", () =>
    db.insert(financeCategories).values({ userId, kind: "savings", name: "X", nameNormalized: "x" }),
  );

  // --- Accounts and settings -----------------------------------------------
  const [bank] = await db.insert(financeAccounts).values(account(userId, "Bank")).returning();
  const [cash] = await db
    .insert(financeAccounts)
    .values({ ...account(userId, "Cash", "cash"), openingBalanceMinor: 4_750_00, openingDate: "2026-08-01" })
    .returning();
  await expectReject("duplicate account name (different case) rejected", "23505", () =>
    db.insert(financeAccounts).values(account(userId, "BANK")),
  );
  const [otherBank] = await db.insert(financeAccounts).values(account(otherUserId, "Bank")).returning();
  report(Boolean(otherBank), "another user may reuse an account name");
  await expectReject("unknown account type rejected", "23514", () =>
    db.insert(financeAccounts).values(account(userId, "Shares", "stocks")),
  );
  const [overdrawn] = await db
    .insert(financeAccounts)
    .values({ ...account(userId, "Card", "card"), openingBalanceMinor: -1_200_00 })
    .returning();
  report(overdrawn?.openingBalanceMinor === -120000, "negative opening balance allowed (bigint round-trips)");

  await db.insert(financeSettings).values({ userId, defaultAccountId: bank.id });
  await db
    .insert(financeSettings)
    .values({ userId, defaultAccountId: cash.id })
    .onConflictDoNothing({ target: financeSettings.userId });
  const settings = await db.query.financeSettings.findFirst({
    where: eq(financeSettings.userId, userId),
    with: { defaultAccount: true },
  });
  report(
    (await db.$count(financeSettings, eq(financeSettings.userId, userId))) === 1 &&
      settings?.defaultAccount?.id === bank.id,
    "duplicate settings insert is a no-op (ON CONFLICT DO NOTHING)",
  );
  report(settings?.weekStartsOn === 1, "settings default weekStartsOn = 1");

  // --- Transactions: kind rules --------------------------------------------
  const base = { userId, accountId: bank.id, occurredOn: "2026-08-05" };
  const inserted = await db
    .insert(financeTransactions)
    .values([
      { ...base, kind: "income", categoryId: salary, amountMinor: 70_792_00 },
      { ...base, kind: "expense", categoryId: food, subcategoryId: snacks, amountMinor: 50_00 },
      // Identical rows on the same day are legitimate.
      { ...base, kind: "expense", categoryId: food, subcategoryId: snacks, amountMinor: 50_00 },
      { ...base, kind: "expense", categoryId: food, amountMinor: 17_50 },
      { ...base, kind: "transfer", toAccountId: cash.id, amountMinor: 2_000_00 },
      { ...base, kind: "adjustment", amountMinor: -350_00 },
    ])
    .returning();
  report(inserted.length === 6, "valid income / expense / transfer / adjustment rows accepted");

  await expectReject("unknown transaction kind rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "refund", amountMinor: 100 }),
  );
  await expectReject("transfer to the same account rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "transfer", toAccountId: bank.id, amountMinor: 100 }),
  );
  await expectReject("transfer without a destination rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "transfer", amountMinor: 100 }),
  );
  await expectReject("expense with a destination account rejected", "23514", () =>
    db
      .insert(financeTransactions)
      .values({ ...base, kind: "expense", categoryId: food, toAccountId: cash.id, amountMinor: 100 }),
  );
  await expectReject("expense without a category rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "expense", amountMinor: 100 }),
  );
  await expectReject("income without a category rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "income", amountMinor: 100 }),
  );
  await expectReject("transfer with a category rejected", "23514", () =>
    db
      .insert(financeTransactions)
      .values({ ...base, kind: "transfer", toAccountId: cash.id, categoryId: food, amountMinor: 100 }),
  );
  await expectReject("adjustment with a subcategory rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "adjustment", subcategoryId: snacks, amountMinor: 100 }),
  );
  await expectReject("zero expense rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "expense", categoryId: food, amountMinor: 0 }),
  );
  await expectReject("negative income rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "income", categoryId: salary, amountMinor: -100 }),
  );
  await expectReject("zero adjustment rejected", "23514", () =>
    db.insert(financeTransactions).values({ ...base, kind: "adjustment", amountMinor: 0 }),
  );
  await expectReject("amount above the ₹1 crore limit rejected", "23514", () =>
    db.insert(financeTransactions).values({
      ...base,
      kind: "adjustment",
      amountMinor: -(FINANCE_LIMITS.maxAmountMinor + 1),
    }),
  );

  // --- FK restrict ----------------------------------------------------------
  await expectReject("deleting an account with transactions is restricted", "23001", () =>
    db.delete(financeAccounts).where(eq(financeAccounts.id, bank.id)),
  );
  await expectReject("deleting a transfer's destination account is restricted", "23001", () =>
    db.delete(financeAccounts).where(eq(financeAccounts.id, cash.id)),
  );
  await expectReject("deleting a category with transactions is restricted", "23001", () =>
    db.delete(financeCategories).where(eq(financeCategories.id, food)),
  );
  await expectReject("deleting a subcategory with transactions is restricted", "23001", () =>
    db.delete(financeCategories).where(eq(financeCategories.id, snacks)),
  );

  // --- Category parent cascade ---------------------------------------------
  const [parent] = await db
    .insert(financeCategories)
    .values({ userId, kind: "expense", name: "Pets", nameNormalized: "pets" })
    .returning();
  await db.insert(financeCategories).values([
    { userId, kind: "expense", parentId: parent.id, name: "Food", nameNormalized: "food" },
    { userId, kind: "expense", parentId: parent.id, name: "Vet", nameNormalized: "vet" },
  ]);
  await expectReject("duplicate subcategory under one parent rejected", "23505", () =>
    db.insert(financeCategories).values({ userId, kind: "expense", parentId: parent.id, name: "VET", nameNormalized: "vet" }),
  );
  await db.delete(financeCategories).where(eq(financeCategories.id, parent.id));
  report(
    (await db.$count(financeCategories, eq(financeCategories.parentId, parent.id))) === 0,
    "deleting an unused parent category removes its subcategories",
  );

  // --- Budgets ---------------------------------------------------------------
  await db.insert(financeBudgets).values([
    { userId, categoryId: food, amountMinor: 8_000_00 },
    { userId, categoryId: food, month: "2026-08-01", amountMinor: 10_000_00 },
  ]);
  report(true, "a default budget and a month override coexist");
  await expectReject("a second default budget for a category rejected", "23505", () =>
    db.insert(financeBudgets).values({ userId, categoryId: food, amountMinor: 1 }),
  );
  await expectReject("a second override for the same month rejected", "23505", () =>
    db.insert(financeBudgets).values({ userId, categoryId: food, month: "2026-08-01", amountMinor: 1 }),
  );
  await expectReject("budget month not on the 1st rejected", "23514", () =>
    db.insert(financeBudgets).values({ userId, categoryId: food, month: "2026-09-15", amountMinor: 100 }),
  );
  await expectReject("zero budget rejected", "23514", () =>
    db.insert(financeBudgets).values({ userId, categoryId: food, month: "2026-10-01", amountMinor: 0 }),
  );

  // --- Recurring rules and occurrences --------------------------------------
  const [rule] = await db
    .insert(financeRecurringRules)
    .values({
      userId,
      kind: "expense",
      accountId: bank.id,
      categoryId: food,
      amountMinor: 999_00,
      description: "Gym fee",
      dayOfMonth: 31,
      startMonth: "2026-08-01",
    })
    .returning();
  report(rule?.mode === "confirm", "recurring rule accepted with default mode confirm");
  await expectReject("recurring dayOfMonth 32 rejected", "23514", () =>
    db.insert(financeRecurringRules).values({ ...rule, id: undefined, dayOfMonth: 32 }),
  );
  await expectReject("recurring adjustment rejected", "23514", () =>
    db.insert(financeRecurringRules).values({ ...rule, id: undefined, kind: "adjustment", categoryId: null }),
  );
  await expectReject("recurring endMonth before startMonth rejected", "23514", () =>
    db.insert(financeRecurringRules).values({ ...rule, id: undefined, endMonth: "2026-07-01" }),
  );
  await expectReject("recurring self-transfer rejected", "23514", () =>
    db
      .insert(financeRecurringRules)
      .values({ ...rule, id: undefined, kind: "transfer", categoryId: null, toAccountId: bank.id }),
  );

  const [posted] = await db
    .insert(financeTransactions)
    .values({ ...base, kind: "expense", categoryId: food, amountMinor: 999_00, recurringRuleId: rule.id })
    .returning();
  await db.insert(financeRecurringOccurrences).values({
    userId,
    ruleId: rule.id,
    month: "2026-08-01",
    status: "posted",
    transactionId: posted.id,
  });
  await expectReject("a second occurrence for the same rule and month rejected", "23505", () =>
    db.insert(financeRecurringOccurrences).values({ userId, ruleId: rule.id, month: "2026-08-01", status: "skipped" }),
  );
  await expectReject("unknown occurrence status rejected", "23514", () =>
    db.insert(financeRecurringOccurrences).values({ userId, ruleId: rule.id, month: "2026-09-01", status: "late" }),
  );
  const ruleWithOccurrences = await db.query.financeRecurringRules.findFirst({
    where: eq(financeRecurringRules.id, rule.id),
    with: { occurrences: { with: { transaction: true } }, transactions: true },
  });
  report(
    ruleWithOccurrences?.occurrences[0]?.transaction?.id === posted.id &&
      ruleWithOccurrences.transactions.length === 1,
    "db.query rule → occurrences → transaction",
  );
  await db.delete(financeRecurringRules).where(eq(financeRecurringRules.id, rule.id));
  const afterRuleDelete = await db.query.financeTransactions.findFirst({ where: eq(financeTransactions.id, posted.id) });
  report(
    (await db.$count(financeRecurringOccurrences, eq(financeRecurringOccurrences.ruleId, rule.id))) === 0 &&
      afterRuleDelete?.recurringRuleId === null,
    "deleting a rule removes its occurrences and keeps its transactions (recurringRuleId NULL)",
  );

  // --- Import batches and mappings -----------------------------------------
  const [batch] = await db
    .insert(financeImportBatches)
    .values({ userId, fileName: "money.xlsx", format: "money_manager", totalRows: 2, insertedRows: 2 })
    .returning();
  await expectReject("unknown import format rejected", "23514", () =>
    db.insert(financeImportBatches).values({ userId, fileName: "x.csv", format: "csv" }),
  );
  const imported = await db
    .insert(financeTransactions)
    .values([
      { ...base, kind: "expense", categoryId: food, amountMinor: 120_00, importBatchId: batch.id, importFingerprint: "a" },
      { ...base, kind: "expense", categoryId: food, amountMinor: 80_00, importBatchId: batch.id, importFingerprint: "b" },
    ])
    .returning({ id: financeTransactions.id });
  await db.delete(financeImportBatches).where(eq(financeImportBatches.id, batch.id));
  const orphaned = await db.$count(
    financeTransactions,
    and(eq(financeTransactions.userId, userId), eq(financeTransactions.importFingerprint, "a")),
  );
  const stillLinked = await db.$count(
    financeTransactions,
    and(eq(financeTransactions.userId, userId), sql`${financeTransactions.importBatchId} is not null`),
  );
  report(
    imported.length === 2 && orphaned === 1 && stillLinked === 0,
    "deleting an import batch row keeps its transactions (importBatchId NULL)",
  );

  await db.insert(financeCategoryMappings).values({
    userId,
    kind: "expense",
    sourceCategoryNormalized: normalizeFinanceName("🍜 Snacks"),
    categoryId: food,
    subcategoryId: snacks,
  });
  await expectReject("duplicate category mapping rejected", "23505", () =>
    db.insert(financeCategoryMappings).values({
      userId,
      kind: "expense",
      sourceCategoryNormalized: "snacks",
      categoryId: otherExpense!,
    }),
  );

  // --- Relational queries --------------------------------------------------
  const rows = await db.query.financeTransactions.findMany({
    where: eq(financeTransactions.userId, userId),
    with: { account: true, toAccount: true, category: true, subcategory: true },
  });
  const transfer = rows.find((row) => row.kind === "transfer");
  const snack = rows.find((row) => row.subcategoryId === snacks);
  report(
    rows.length > 0 &&
      rows.every((row) => row.account.id === row.accountId) &&
      transfer?.toAccount?.id === cash.id &&
      snack?.category?.id === food &&
      snack.subcategory?.name === "Snacks",
    "db.query transactions with account, toAccount, category, subcategory",
  );
  const tree = await db.query.financeCategories.findFirst({
    where: eq(financeCategories.id, food),
    with: { children: true, budgets: true },
  });
  report(
    (tree?.children.length ?? 0) > 0 && tree?.budgets.length === 2,
    "db.query category with children and budgets",
  );
  const owner = await db.query.user.findFirst({
    where: eq(user.id, userId),
    with: { financeSettings: true, financeAccounts: true, financeTransactions: true },
  });
  report(
    Boolean(owner?.financeSettings) && (owner?.financeAccounts.length ?? 0) >= 3,
    "db.query user → finance settings / accounts / transactions",
  );

  // --- Index use for a 12-month per-account aggregate ----------------------
  // Tables are tiny, so the planner would pick a seq scan; disabling it shows
  // the (userId, accountId, occurredOn) index is usable.
  // Most test rows sit on Bank, so query Cash (a few rows) after ANALYZE: the
  // accountId column is then selective, as it is for a real user's accounts.
  await db.insert(financeTransactions).values(
    ["2026-06-03", "2026-07-11", "2026-08-20"].map((occurredOn) => ({
      userId,
      accountId: cash.id,
      kind: "expense",
      categoryId: food,
      amountMinor: 40_00,
      occurredOn,
    })),
  );
  await db.execute(sql`analyze "FinanceTransaction"`);
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local enable_seqscan = off`);
    const plan = await tx.execute<{ "QUERY PLAN": string }>(sql`
      explain select date_trunc('month', "occurredOn") as month, sum("amountMinor")
      from "FinanceTransaction"
      where "userId" = ${userId} and "accountId" = ${cash.id}
        and "occurredOn" >= (current_date - interval '12 months')
      group by 1
    `);
    const text = plan.rows.map((row) => row["QUERY PLAN"]).join(" | ");
    report(
      text.includes("FinanceTransaction_userId_accountId_occurredOn_idx"),
      "12-month per-account aggregate uses the userId/accountId/occurredOn index",
      text.split(" | ").find((line) => /Index|Bitmap/.test(line))?.trim() ?? text.split(" | ")[0],
    );
  });

  // --- Cascade on user delete ----------------------------------------------
  report((await countFor(userId)) > 0, "temporary user has finance rows before delete");
  await db.delete(user).where(eq(user.id, userId));
  report((await countFor(userId)) === 0, "deleting the user leaves no finance rows");
  report((await countFor(otherUserId)) === 1, "another user's finance rows are untouched");
}

async function existingCounts() {
  return Promise.all([
    db.$count(user, sql`${user.id} not like 'finance-verify-%'`),
    db.$count(projects),
    db.$count(tasks),
  ]);
}

async function main() {
  const before = await existingCounts();
  const userId = `finance-verify-${createId()}`;
  const otherUserId = `finance-verify-${createId()}`;
  await db.insert(user).values([
    { id: userId, name: "Finance verify", email: `${userId}@example.invalid` },
    { id: otherUserId, name: "Finance verify 2", email: `${otherUserId}@example.invalid` },
  ]);
  try {
    await run(userId, otherUserId);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
    await db.delete(user).where(eq(user.id, otherUserId));
  }
  const after = await existingCounts();
  report(
    before.every((count, index) => count === after[index]),
    "existing user / Project / Task row counts unchanged",
    `user ${after[0]}, Project ${after[1]}, Task ${after[2]}`,
  );
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  return failures === 0;
}

main()
  .then((ok) => process.exit(ok ? 0 : 1))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
