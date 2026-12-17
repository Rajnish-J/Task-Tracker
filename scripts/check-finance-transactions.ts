// Checks the transaction write path against a live database (finance spec 5):
//   - an expense with an income category is rejected on categoryId;
//   - another user's account / category reads as "not found";
//   - a subcategory must sit under its category; archived accounts are refused
//     (but stay editable on rows that already use them);
//   - an edit rewrites every later month's carry-forward on the next read;
//   - an unchanged save writes nothing; an edit clears importFingerprint;
//   - delete then undo restores identical balances and ids, a repeated undo
//     restores nothing twice, and a recurring-posted row's occurrence is
//     marked skipped on delete and posted again on undo;
//   - a partial restore reports the rows whose account was deleted meanwhile;
//   - a 200-row bulk delete + undo round-trips in one go; bulk category and
//     account changes keep the kind checks.
// Works inside one temporary user (finance-txn-<id>@example.invalid) whose
// rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:transactions   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeCategories,
  financeRecurringOccurrences,
  financeRecurringRules,
  financeTransactions,
  user,
} from "@/lib/db/schema";
import { FinanceValidationError } from "@/lib/finance/errors";
import { getLedgerForUser } from "@/lib/finance/ledger-queries";
import {
  bulkUpdateTransactionsCore,
  createTransactionCore,
  deleteTransactionsCore,
  restoreTransactionsCore,
  updateTransactionCore,
} from "@/lib/finance/mutations";
import { decodeCursor, parseTransactionFilters } from "@/lib/finance/transaction-filters";
import { getRecentCombosForUser, getTransactionsForUser, getTransactionTotalsForUser } from "@/lib/finance/transaction-queries";
import { createFinanceUndoToken, verifyFinanceUndoToken } from "@/lib/finance/undo-token";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// The error's field errors, or null when the call didn't throw ours.
async function failure(fn: () => Promise<unknown>): Promise<FinanceValidationError | null> {
  try {
    await fn();
    return null;
  } catch (error) {
    return error instanceof FinanceValidationError ? error : null;
  }
}

const TODAY = "2026-12-14";

async function run(userId: string, strangerId: string) {
  const [food, snacks, salary, otherIncome] = await db
    .insert(financeCategories)
    .values([
      { userId, kind: "expense", name: "Food", nameNormalized: "food" },
      { userId, kind: "expense", name: "Snacks", nameNormalized: "snacks" },
      { userId, kind: "income", name: "Salary", nameNormalized: "salary" },
      { userId, kind: "income", name: "Bonus", nameNormalized: "bonus" },
    ])
    .returning();
  await db.update(financeCategories).set({ parentId: food.id }).where(eq(financeCategories.id, snacks.id));
  const [bank, cash, oldCard] = await db
    .insert(financeAccounts)
    .values([
      { userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 0, openingDate: "2026-01-01" },
      { userId, name: "Cash", nameNormalized: "cash", type: "cash", openingBalanceMinor: 0, openingDate: "2026-01-01" },
      { userId, name: "Old card", nameNormalized: "old card", type: "card", openingBalanceMinor: 0, openingDate: "2026-01-01" },
    ])
    .returning();
  const [strangerAccount] = await db
    .insert(financeAccounts)
    .values({ userId: strangerId, name: "Theirs", nameNormalized: "theirs", type: "bank", openingBalanceMinor: 0 })
    .returning();
  const [strangerCategory] = await db
    .insert(financeCategories)
    .values({ userId: strangerId, kind: "expense", name: "Theirs", nameNormalized: "theirs" })
    .returning();

  const expense = (amountMinor: number, occurredOn: string, extra: Record<string, unknown> = {}) => ({
    kind: "expense" as const,
    amountMinor,
    occurredOn,
    accountId: bank.id,
    categoryId: food.id,
    ...extra,
  });
  const ledger = () => getLedgerForUser(db, userId, { from: "2026-01", to: "2026-12", currentMonth: "2026-12" });
  const closings = async () => (await ledger()).total.map((m) => m.closing);

  // --- validation and ownership -------------------------------------------
  let err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { categoryId: salary.id })));
  report(err?.fieldErrors.categoryId !== undefined, "expense with an income category is rejected on categoryId", err?.fieldErrors.categoryId);
  err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { accountId: strangerAccount.id })));
  report(err?.code === "not_found" && err.fieldErrors.accountId === "Account not found.", "another user's account reads as not found");
  err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { categoryId: strangerCategory.id })));
  report(err?.code === "not_found", "another user's category reads as not found");
  err = await failure(() =>
    createTransactionCore(userId, { kind: "transfer", amountMinor: 100, occurredOn: "2026-12-01", accountId: bank.id, toAccountId: strangerAccount.id }),
  );
  report(err?.fieldErrors.toAccountId === "Account not found.", "another user's to-account reads as not found");
  err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { subcategoryId: salary.id })));
  report(err?.fieldErrors.subcategoryId !== undefined, "an income subcategory under an expense is rejected");
  err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { categoryId: snacks.id })));
  report(err?.fieldErrors.categoryId !== undefined, "a subcategory can't be used as the category");
  err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { subcategoryId: otherIncome.id })));
  report(err !== null, "a subcategory from another parent is rejected");
  await db.update(financeAccounts).set({ archivedAt: new Date() }).where(eq(financeAccounts.id, oldCard.id));
  err = await failure(() => createTransactionCore(userId, expense(100, "2026-12-01", { accountId: oldCard.id })));
  report(err?.fieldErrors.accountId !== undefined, "an archived account is refused for a new row");

  // --- carry-forward follows edits ----------------------------------------
  await createTransactionCore(userId, { kind: "income", amountMinor: 10_000_00, occurredOn: "2026-01-01", accountId: bank.id, categoryId: salary.id });
  const { id: jan } = await createTransactionCore(userId, expense(8_000_00, "2026-01-15", { subcategoryId: snacks.id }));
  const febBefore = (await ledger()).total[1];
  report(febBefore.opening === 2_000_00, "Jan 10k − 8k carries ₹2,000 into Feb", String(febBefore.opening));
  const edit = await updateTransactionCore(userId, { id: jan, ...expense(7_500_00, "2026-01-15", { subcategoryId: snacks.id }) });
  const febAfter = (await ledger()).total[1];
  report(edit.changed && febAfter.opening === 2_500_00, "editing Jan to ₹7,500 moves Feb's carry-forward to ₹2,500", String(febAfter.opening));
  const same = await updateTransactionCore(userId, { id: jan, ...expense(7_500_00, "2026-01-15", { subcategoryId: snacks.id }) });
  report(!same.changed, "an unchanged save is a no-op");

  const [imported] = await db
    .insert(financeTransactions)
    .values({ userId, kind: "expense", accountId: bank.id, categoryId: food.id, amountMinor: 50_00, occurredOn: "2026-02-02", importFingerprint: "fp-1" })
    .returning();
  await updateTransactionCore(userId, { id: imported.id, ...expense(60_00, "2026-02-02") });
  const [afterImport] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, imported.id));
  report(afterImport.importFingerprint === null, "editing an imported row clears its fingerprint");

  // Edits may keep using an archived account the row already has.
  const [cardRow] = await db
    .insert(financeTransactions)
    .values({ userId, kind: "expense", accountId: oldCard.id, categoryId: food.id, amountMinor: 10_00, occurredOn: "2026-03-03" })
    .returning();
  const keep = await failure(() => updateTransactionCore(userId, { id: cardRow.id, ...expense(20_00, "2026-03-03", { accountId: oldCard.id }) }));
  report(keep === null, "an archived account stays editable on a row that already uses it");

  // Kind change: expense -> transfer drops the category.
  const toTransfer = await updateTransactionCore(userId, {
    id: cardRow.id,
    kind: "transfer",
    amountMinor: 20_00,
    occurredOn: "2026-03-03",
    accountId: oldCard.id,
    toAccountId: cash.id,
  });
  const [transferred] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, cardRow.id));
  report(toTransfer.changed && transferred.kind === "transfer" && transferred.categoryId === null, "switching kind to transfer clears the category");

  err = await failure(() => updateTransactionCore(userId, { id: "doesnotexist", ...expense(1_00, "2026-01-01") }));
  report(err?.code === "not_found", "editing a deleted row says it no longer exists");
  err = await failure(() => updateTransactionCore(strangerId, { id: jan, ...expense(1_00, "2026-01-01", { accountId: strangerAccount.id, categoryId: strangerCategory.id }) }));
  report(err?.code === "not_found", "another user can't edit this user's row");

  // --- adjustments --------------------------------------------------------
  const [adjustment] = await db
    .insert(financeTransactions)
    .values({ userId, kind: "adjustment", accountId: bank.id, amountMinor: -250_00, occurredOn: "2026-02-10", description: "Reconciled" })
    .returning();
  const adjusted = await updateTransactionCore(userId, { id: adjustment.id, kind: "adjustment", amountMinor: -300_00, occurredOn: "2026-02-11", description: "Fixed" });
  const [adjustedRow] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, adjustment.id));
  report(adjusted.changed && adjustedRow.amountMinor === -300_00 && adjustedRow.kind === "adjustment" && adjustedRow.accountId === bank.id, "an adjustment edits amount, date and note and keeps its account");
  const same2 = await updateTransactionCore(userId, { id: adjustment.id, kind: "adjustment", amountMinor: -300_00, occurredOn: "2026-02-11", description: "Fixed" });
  report(!same2.changed, "an unchanged adjustment save is a no-op");
  err = await failure(() => updateTransactionCore(userId, { id: adjustment.id, ...expense(1_00, "2026-02-11") }));
  report(err !== null, "an adjustment can't be turned into an expense");
  err = await failure(() => updateTransactionCore(userId, { id: jan, kind: "adjustment", amountMinor: 1_00, occurredOn: "2026-01-15" }));
  report(err !== null, "an expense can't be turned into an adjustment");

  // --- delete and undo ----------------------------------------------------
  const before = await closings();
  const rule = (
    await db
      .insert(financeRecurringRules)
      .values({ userId, kind: "expense", accountId: bank.id, categoryId: food.id, amountMinor: 99_00, dayOfMonth: 5, startMonth: "2026-10-01", description: "Netflix", mode: "confirm" })
      .returning()
  )[0];
  const [posted] = await db
    .insert(financeTransactions)
    .values({ userId, kind: "expense", accountId: bank.id, categoryId: food.id, amountMinor: 99_00, occurredOn: "2026-11-05", recurringRuleId: rule.id })
    .returning();
  const [occurrence] = await db
    .insert(financeRecurringOccurrences)
    .values({ userId, ruleId: rule.id, month: "2026-11-01", status: "posted", transactionId: posted.id })
    .returning();
  const withRecurring = await closings();

  const snapshot = await deleteTransactionsCore(userId, [jan, posted.id]);
  const [afterDelete] = await db.select().from(financeRecurringOccurrences).where(eq(financeRecurringOccurrences.id, occurrence.id));
  report(snapshot.length === 2 && afterDelete.status === "skipped", "deleting a recurring-posted row marks its occurrence skipped");
  report(JSON.stringify(await closings()) !== JSON.stringify(withRecurring), "deleting changes the balances");

  const token = createFinanceUndoToken({ userId, rows: snapshot }, "check-secret");
  report(verifyFinanceUndoToken(token, userId, "check-secret")?.rows.length === 2, "the undo token carries the deleted rows");
  report(verifyFinanceUndoToken(token, strangerId, "check-secret") === null, "another user can't use the token");

  const restored = await restoreTransactionsCore(userId, snapshot);
  report(restored.restored === 2 && restored.skipped === 0, "undo restores both rows");
  report(JSON.stringify(await closings()) === JSON.stringify(withRecurring), "balances are identical after delete + undo");
  const [afterUndo] = await db.select().from(financeRecurringOccurrences).where(eq(financeRecurringOccurrences.id, occurrence.id));
  report(afterUndo.status === "posted" && afterUndo.transactionId === posted.id, "undo marks the occurrence posted again");
  const [janAgain] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, jan));
  report(janAgain.amountMinor === 7_500_00 && janAgain.subcategoryId === snacks.id, "undo restores the exact row, id included");
  const twice = await restoreTransactionsCore(userId, snapshot);
  report(twice.restored === 0, "a repeated undo restores nothing twice");
  void before;

  // --- partial restore ----------------------------------------------------
  const [tmpAccount] = await db
    .insert(financeAccounts)
    .values({ userId, name: "Temp", nameNormalized: "temp", type: "cash", openingBalanceMinor: 0, openingDate: "2026-01-01" })
    .returning();
  const tmp = await createTransactionCore(userId, expense(5_00, "2026-12-01", { accountId: tmpAccount.id }));
  const tmpSnapshot = await deleteTransactionsCore(userId, [tmp.id]);
  await db.delete(financeAccounts).where(eq(financeAccounts.id, tmpAccount.id));
  const partial = await restoreTransactionsCore(userId, tmpSnapshot);
  report(partial.restored === 0 && partial.skipped === 1, "undo reports a row whose account was deleted meanwhile");

  // --- bulk ---------------------------------------------------------------
  const bulkIds: string[] = [];
  const rows = Array.from({ length: 200 }, (_, i) => ({
    userId,
    kind: "expense" as const,
    accountId: bank.id,
    categoryId: food.id,
    amountMinor: 1_00 + i,
    occurredOn: "2026-12-02",
  }));
  for (const row of await db.insert(financeTransactions).values(rows).returning({ id: financeTransactions.id })) bulkIds.push(row.id);
  const bulkBefore = await closings();
  const started = Date.now();
  const bulkSnapshot = await deleteTransactionsCore(userId, bulkIds);
  report(bulkSnapshot.length === 200, "bulk delete of 200 rows completes in one transaction", `${Date.now() - started}ms`);
  const bulkToken = createFinanceUndoToken({ userId, rows: bulkSnapshot }, "check-secret");
  const bulkPayload = verifyFinanceUndoToken(bulkToken, userId, "check-secret");
  report(bulkPayload?.rows.length === 200, "a 200-row undo token verifies", `${bulkToken.length} chars`);
  const bulkRestored = await restoreTransactionsCore(userId, bulkPayload!.rows);
  report(bulkRestored.restored === 200 && JSON.stringify(await closings()) === JSON.stringify(bulkBefore), "undoing 200 rows restores identical balances");

  const recategorised = await bulkUpdateTransactionsCore(userId, { ids: bulkIds.slice(0, 5), categoryId: food.id, subcategoryId: snacks.id });
  report(recategorised.updated === 5, "bulk category change updates the selected rows");
  err = await failure(() => bulkUpdateTransactionsCore(userId, { ids: bulkIds.slice(0, 5), categoryId: salary.id }));
  report(err?.fieldErrors.categoryId !== undefined, "bulk: an income category on expense rows is rejected");
  const moved = await bulkUpdateTransactionsCore(userId, { ids: bulkIds.slice(0, 5), accountId: cash.id });
  report(moved.updated === 5, "bulk account change updates the selected rows");
  err = await failure(() => bulkUpdateTransactionsCore(userId, { ids: bulkIds.slice(0, 5), accountId: strangerAccount.id }));
  report(err?.code === "not_found", "bulk: another user's account reads as not found");
  err = await failure(() => bulkUpdateTransactionsCore(strangerId, { ids: bulkIds.slice(0, 5), accountId: strangerAccount.id }));
  report(err?.code === "not_found", "bulk: another user can't touch these rows");
  err = await failure(() => deleteTransactionsCore(strangerId, bulkIds.slice(0, 5)));
  report(err?.code === "not_found", "another user can't delete these rows");

  // --- the Transactions page's list ---------------------------------------
  const page = (params: Record<string, string>) => parseTransactionFilters(params, TODAY);
  await db.delete(financeTransactions).where(eq(financeTransactions.userId, userId));
  const many = Array.from({ length: 230 }, (_, i) => ({
    userId,
    kind: (i % 5 === 0 ? "income" : "expense") as "income" | "expense",
    accountId: i % 2 === 0 ? bank.id : cash.id,
    categoryId: i % 5 === 0 ? salary.id : food.id,
    amountMinor: 100 + i,
    occurredOn: `2026-12-${String((i % 9) + 1).padStart(2, "0")}`,
    // Same-day rows share a timestamp for some, to exercise the tie-breaks.
    occurredAt: i % 3 === 0 ? new Date(`2026-12-0${(i % 9) + 1}T10:00:00Z`) : null,
    description: i === 7 ? "100% sure_thing" : i === 8 ? "100 sure thing" : `Item ${i}`,
  }));
  await db.insert(financeTransactions).values(many);
  const month = page({ month: "2026-12" });
  const seen = new Set<string>();
  let cursor: string | null = null;
  let pages = 0;
  let sorted = true;
  let previous: { on: string } | null = null;
  do {
    const result = await getTransactionsForUser(db, userId, month, decodeCursor(cursor));
    pages += 1;
    for (const row of result.rows) {
      seen.add(row.id);
      if (previous && row.occurredOn > previous.on) sorted = false;
      previous = { on: row.occurredOn };
    }
    cursor = result.nextCursor;
  } while (cursor && pages < 10);
  report(pages === 3 && seen.size === 230, "cursor paging walks 230 rows in 3 pages without repeats or gaps", `${pages} pages, ${seen.size} rows`);
  report(sorted, "rows come newest day first");
  const totals = await getTransactionTotalsForUser(db, userId, month);
  report(totals.count === 230, "totals count every matching row, not one page", String(totals.count));
  const kindOnly = await getTransactionTotalsForUser(db, userId, page({ month: "2026-12", kind: "income" }));
  report(kindOnly.count === 46 && kindOnly.spentMinor === 0, "the kind filter narrows the rows", String(kindOnly.count));
  const byAccount = await getTransactionsForUser(db, userId, page({ month: "2026-12", account: cash.id }));
  report(byAccount.rows.every((row) => row.accountId === cash.id) && byAccount.rows.length === 100, "the account filter keeps one account");
  const percent = await getTransactionsForUser(db, userId, page({ month: "2026-12", q: "100%" }));
  report(percent.rows.length === 1 && percent.rows[0].description === "100% sure_thing", "% in a search matches itself, not everything");
  const underscore = await getTransactionsForUser(db, userId, page({ month: "2026-12", q: "sure_thing" }));
  report(underscore.rows.length === 1, "_ in a search matches itself, not any character");
  const caseless = await getTransactionsForUser(db, userId, page({ month: "2026-12", q: "ITEM 20" }));
  report(caseless.rows.length >= 1, "search ignores case");
  const noSlice = await getTransactionsForUser(db, userId, page({ month: "2026-11" }));
  report(noSlice.rows.length === 0 && noSlice.nextCursor === null, "another month is empty");
  const custom = await getTransactionsForUser(db, userId, page({ from: "2026-12-01", to: "2026-12-01" }));
  report(custom.rows.length > 0 && custom.rows.every((row) => row.occurredOn === "2026-12-01"), "a custom range replaces the month");
  // --- recent combinations ------------------------------------------------
  await db.delete(financeTransactions).where(eq(financeTransactions.userId, userId));
  const logged = (description: string, amountMinor: number, occurredOn: string, accountId = bank.id, kind: "expense" | "income" = "expense") =>
    ({ userId, kind, accountId, categoryId: kind === "income" ? salary.id : food.id, amountMinor, occurredOn, description });
  await db.insert(financeTransactions).values([
    logged("Egg", 206_00, "2026-12-01"),
    logged("Egg", 206_00, "2026-12-05", cash.id),
    logged("Egg", 206_00, "2026-12-09", cash.id),
    logged("Metro", 700_00, "2026-12-02"),
    logged("Metro", 700_00, "2026-12-08"),
    logged("Old habit", 50_00, "2026-09-01"),
    logged("Old habit", 50_00, "2026-09-02"),
    logged("Salary", 50_000_00, "2026-12-03", bank.id, "income"),
  ]);
  await db.insert(financeTransactions).values({ userId, kind: "transfer", accountId: bank.id, toAccountId: cash.id, amountMinor: 900_00, occurredOn: "2026-12-04", description: "Egg" });
  await db.insert(financeTransactions).values({ userId, kind: "transfer", accountId: bank.id, toAccountId: cash.id, amountMinor: 900_00, occurredOn: "2026-12-06", description: "Egg" });
  await db.insert(financeTransactions).values({ userId, kind: "adjustment", accountId: bank.id, amountMinor: 1_00, occurredOn: "2026-12-07", description: "Egg" });
  const recent = await getRecentCombosForUser(db, userId, "2026-10-15", 6);
  report(recent[0]?.description === "Egg" && recent[0].count === 3 && recent[0].accountId === cash.id, "the most frequent combination comes first, with its latest account");
  report(recent[1]?.description === "Metro" && recent[1].count === 2, "then the next most frequent");
  report(!recent.some((combo) => combo.description === "Old habit"), "combinations older than the window are left out");
  report(recent.every((combo) => combo.kind === "expense" || combo.kind === "income") && !recent.some((combo) => combo.amountMinor === 900_00 || combo.amountMinor === 1_00), "transfers and adjustments are never suggested");
  report((await getRecentCombosForUser(db, strangerId, "2026-10-15", 6)).length === 0, "another user's history isn't suggested");

  const theirs = await getTransactionsForUser(db, strangerId, month);
  report(theirs.rows.length === 0, "another user sees none of these rows");
}

async function main() {
  const userId = `finance-txn-${createId()}`;
  const strangerId = `finance-txn-other-${createId()}`;
  await db.insert(user).values([
    { id: userId, name: "Finance txn check", email: `${userId}@example.invalid` },
    { id: strangerId, name: "Finance txn other", email: `${strangerId}@example.invalid` },
  ]);
  try {
    await run(userId, strangerId);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
    await db.delete(user).where(eq(user.id, strangerId));
  }
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
