// Checks the budget write path against a live database (finance spec 8):
//   - a default of ₹8,000 plus a December override of ₹12,000 resolves to
//     ₹8,000 in November and ₹12,000 in December; clearing the override reverts
//     December to ₹8,000; setting again updates in place (one row);
//   - subcategory spend rolls up into the parent's budget;
//   - budgets are refused on subcategories, income categories, archived
//     categories and another user's categories;
//   - an archived category keeps its budget but it is hidden;
//   - clearing a budget that isn't there is not an error;
//   - the Budgets page view carries the same budgets as the Overview's loader
//     (so the totals match), and "Avg last 6 months" averages the six months
//     before the viewed one;
//   - copying last month writes overrides equal to its effective budgets, asks
//     before changing an existing override, and "make these the defaults"
//     promotes overrides; "edit all" is all-or-nothing in one transaction;
//   - an expense that crosses 80% or 100% yields exactly one warning per
//     crossing, the rail's over-budget flag follows the current month.
// Works inside one temporary user (finance-budgets-<id>@example.invalid) whose
// rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:budgets   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeBudgets, financeCategories, financeTransactions, user } from "@/lib/db/schema";
import { getBudgetsForUser, getBudgetsViewForUser } from "@/lib/finance/budget-queries";
import { budgetWarningFor, hasOverBudget, summariseBudgets } from "@/lib/finance/budgets";
import { FinanceValidationError } from "@/lib/finance/errors";
import {
  clearBudgetCore,
  copyBudgetsFromPreviousMonthCore,
  previewCopyBudgetsCore,
  promoteOverridesToDefaultsCore,
  setBudgetCore,
  setBudgetsBulkCore,
} from "@/lib/finance/mutations";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function rejects(promise: Promise<unknown>): Promise<FinanceValidationError | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    if (error instanceof FinanceValidationError) return error;
    throw error;
  }
}

async function run(userId: string, strangerId: string) {
  const [food, snacks, salary, travel] = await db
    .insert(financeCategories)
    .values([
      { userId, kind: "expense", name: "Food", nameNormalized: "food" },
      { userId, kind: "expense", name: "Snacks", nameNormalized: "snacks" },
      { userId, kind: "income", name: "Salary", nameNormalized: "salary" },
      { userId, kind: "expense", name: "Travel", nameNormalized: "travel" },
    ])
    .returning();
  await db.update(financeCategories).set({ parentId: food.id }).where(eq(financeCategories.id, snacks.id));
  const [theirs] = await db
    .insert(financeCategories)
    .values({ userId: strangerId, kind: "expense", name: "Theirs", nameNormalized: "theirs" })
    .returning();
  const [bank] = await db
    .insert(financeAccounts)
    .values({ userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 50_000_00, openingDate: "2026-10-01" })
    .returning();
  await db.insert(financeTransactions).values([
    { userId, kind: "expense", accountId: bank.id, categoryId: food.id, amountMinor: 5_000_00, occurredOn: "2026-12-02" },
    { userId, kind: "expense", accountId: bank.id, categoryId: food.id, subcategoryId: snacks.id, amountMinor: 1_000_00, occurredOn: "2026-12-03" },
  ]);

  const rowCount = async () =>
    (await db.select({ id: financeBudgets.id }).from(financeBudgets).where(eq(financeBudgets.userId, userId))).length;
  const forMonth = async (month: "2026-11" | "2026-12") =>
    (await getBudgetsForUser(db, userId, month)).budgets.find((b) => b.categoryId === food.id);

  // --- Default + override ------------------------------------------------------
  await setBudgetCore(userId, { categoryId: food.id, scope: "default", month: null, amountMinor: 8_000_00 });
  await setBudgetCore(userId, { categoryId: food.id, scope: "month", month: "2026-12", amountMinor: 12_000_00 });
  const nov = await forMonth("2026-11");
  const dec = await forMonth("2026-12");
  report(nov?.budgetMinor === 8_000_00 && nov.source === "default", "November resolves to the ₹8,000 default");
  report(dec?.budgetMinor === 12_000_00 && dec.source === "override", "December resolves to the ₹12,000 override");
  report(dec?.spentMinor === 6_000_00, "snacks spend rolls up into Food", `spent ${dec?.spentMinor}`);

  await setBudgetCore(userId, { categoryId: food.id, scope: "default", month: null, amountMinor: 9_000_00 });
  await setBudgetCore(userId, { categoryId: food.id, scope: "month", month: "2026-12", amountMinor: 13_000_00 });
  report((await rowCount()) === 2, "setting again updates the same two rows", `rows ${await rowCount()}`);
  report((await forMonth("2026-12"))?.budgetMinor === 13_000_00, "the override amount was updated");

  await clearBudgetCore(userId, { categoryId: food.id, scope: "month", month: "2026-12" });
  const reverted = await forMonth("2026-12");
  report(reverted?.budgetMinor === 9_000_00 && reverted.source === "default", "clearing the override reverts December to the default");
  report((await rowCount()) === 1, "only the override was removed");
  await clearBudgetCore(userId, { categoryId: food.id, scope: "month", month: "2026-12" });
  report(true, "clearing a budget that isn't there is not an error");

  // --- Refusals ---------------------------------------------------------------
  const refused = async (categoryId: string) =>
    rejects(setBudgetCore(userId, { categoryId, scope: "default", month: null, amountMinor: 1_00 }));
  report((await refused(snacks.id))?.fieldErrors.categoryId !== undefined, "a subcategory can't have a budget");
  report((await refused(salary.id))?.fieldErrors.categoryId !== undefined, "an income category can't have a budget");
  const foreign = await refused(theirs.id);
  report(foreign?.code === "not_found", "another user's category is refused as not found");
  report((await rowCount()) === 1, "refused writes leave no rows");
  report(
    (await db.select().from(financeBudgets).where(eq(financeBudgets.categoryId, theirs.id))).length === 0,
    "nothing was written for the other user's category",
  );

  // --- Archived ---------------------------------------------------------------
  await setBudgetCore(userId, { categoryId: travel.id, scope: "default", month: null, amountMinor: 2_000_00 });
  await db.update(financeCategories).set({ archivedAt: new Date() }).where(eq(financeCategories.id, travel.id));
  const afterArchive = await getBudgetsForUser(db, userId, "2026-12");
  report(!afterArchive.budgets.some((b) => b.categoryId === travel.id), "an archived category's budget is hidden");
  report(
    (await db.select().from(financeBudgets).where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.categoryId, travel.id)))).length === 1,
    "…but kept",
  );
  report((await refused(travel.id))?.fieldErrors.categoryId !== undefined, "an archived category can't take a new budget");
  await clearBudgetCore(userId, { categoryId: travel.id, scope: "default", month: null });
  report((await rowCount()) === 1, "an archived category's budget can still be cleared");

  // --- Page view ---------------------------------------------------------------
  await setBudgetCore(userId, { categoryId: food.id, scope: "default", month: null, amountMinor: 9_000_00 });
  const [travelAgain] = await db.select().from(financeCategories).where(eq(financeCategories.id, travel.id));
  await db.update(financeCategories).set({ archivedAt: null }).where(eq(financeCategories.id, travelAgain.id));
  // ₹6,000 of travel spread over Jun–Nov 2026 → ₹1,000 a month for December.
  await db.insert(financeTransactions).values(
    ["2026-06-10", "2026-08-10", "2026-11-10"].map((occurredOn) => ({
      userId,
      kind: "expense" as const,
      accountId: bank.id,
      categoryId: travel.id,
      amountMinor: 2_000_00,
      occurredOn,
    })),
  );
  const view = await getBudgetsViewForUser(db, userId, "2026-12", "2026-12-14");
  const overview = await getBudgetsForUser(db, userId, "2026-12");
  report(
    JSON.stringify(view.rows) === JSON.stringify(overview.budgets),
    "the page's rows equal the Overview loader's budgets",
  );
  report(
    summariseBudgets(view.rows).budgetedMinor === 9_000_00 && summariseBudgets(view.rows).spentMinor === 6_000_00,
    "the summary totals ₹9,000 budgeted and ₹6,000 spent",
  );
  const travelOther = view.others.find((item) => item.categoryId === travel.id);
  report(travelOther?.suggestionMinor === 1_000_00, "travel's suggestion is its 6-month average", `got ${travelOther?.suggestionMinor}`);
  report(!view.others.some((item) => item.categoryId === snacks.id || item.categoryId === salary.id), "subcategories and income aren't offered a budget");
  report(view.isCurrentMonth, "2026-12 is the current month on 2026-12-14");

  // --- Warnings ----------------------------------------------------------------
  // Food: ₹9,000 budget, ₹6,000 spent in December.
  const standing = async () => (await getBudgetsForUser(db, userId, "2026-12")).budgets.find((b) => b.categoryId === food.id)!;
  const spend = async (amountMinor: number) => {
    const before = await standing();
    const warning = budgetWarningFor(before.name, before.budgetMinor, before.spentMinor, amountMinor);
    await db.insert(financeTransactions).values({
      userId,
      kind: "expense",
      accountId: bank.id,
      categoryId: food.id,
      amountMinor,
      occurredOn: "2026-12-10",
    });
    return warning;
  };
  report((await spend(500_00)) === null, "₹6,500 of ₹9,000 (72%) gives no warning");
  report((await spend(1_000_00))?.level === "warning", "crossing 80% warns once", "₹7,500 = 83%");
  report((await spend(200_00)) === null, "staying between 80% and 100% doesn't warn again");
  report((await spend(1_500_00))?.level === "over", "crossing 100% warns once", "₹9,200 = 102%");
  report((await spend(300_00)) === null, "spending on while over doesn't warn again");
  report(hasOverBudget((await getBudgetsForUser(db, userId, "2026-12")).budgets), "the rail flag is on while a category is over");
  report(!hasOverBudget((await getBudgetsForUser(db, userId, "2026-11")).budgets), "…and off for a month with nothing over");

  // --- Copy, promote, bulk -----------------------------------------------------
  // Start from a clean slate in January: Dec 2025 = defaults only.
  await db.delete(financeBudgets).where(eq(financeBudgets.userId, userId));
  await setBudgetCore(userId, { categoryId: food.id, scope: "default", month: null, amountMinor: 8_000_00 });
  await setBudgetCore(userId, { categoryId: travel.id, scope: "default", month: null, amountMinor: 2_000_00 });
  await setBudgetCore(userId, { categoryId: food.id, scope: "month", month: "2026-11", amountMinor: 7_000_00 });
  const preview = await previewCopyBudgetsCore(userId, "2026-12");
  report(
    preview.toCreate.length === 1 && preview.toCreate[0].categoryId === food.id && preview.unchanged === 1,
    "the preview lists Food (₹7,000 vs the ₹8,000 default) and skips Travel, already ₹2,000",
  );
  const copied = await copyBudgetsFromPreviousMonthCore(userId, { month: "2026-12" });
  const decFood = (await getBudgetsForUser(db, userId, "2026-12")).budgets.find((b) => b.categoryId === food.id);
  report(copied.created === 1 && decFood?.budgetMinor === 7_000_00 && decFood.source === "override", "copy writes November's effective ₹7,000 as December's override");

  await setBudgetCore(userId, { categoryId: food.id, scope: "month", month: "2026-12", amountMinor: 5_000_00 });
  const refusedCopy = await rejects(copyBudgetsFromPreviousMonthCore(userId, { month: "2026-12" }));
  report(refusedCopy !== null, "copying over a different override is refused without confirmation", refusedCopy?.message);
  report(
    (await getBudgetsForUser(db, userId, "2026-12")).budgets.find((b) => b.categoryId === food.id)?.budgetMinor === 5_000_00,
    "…and writes nothing",
  );
  const overwritten = await copyBudgetsFromPreviousMonthCore(userId, { month: "2026-12", overwrite: true });
  report(overwritten.overwritten === 1, "with confirmation it overwrites that one override");

  const promoted = await promoteOverridesToDefaultsCore(userId, "2026-12");
  const defaults = await db.select().from(financeBudgets).where(and(eq(financeBudgets.userId, userId)));
  report(promoted.promoted >= 1, "promote reports the overrides it turned into defaults");
  report(
    defaults.filter((row) => row.month === "2026-12-01").length === 0 &&
      defaults.some((row) => row.categoryId === food.id && row.month === null && Number(row.amountMinor) === 7_000_00),
    "promote moves December's override into the default and removes the override",
  );

  const beforeBulk = (await db.select().from(financeBudgets).where(eq(financeBudgets.userId, userId))).length;
  const bulkRefused = await rejects(
    setBudgetsBulkCore(userId, {
      scope: "default",
      month: null,
      items: [
        { categoryId: travel.id, amountMinor: 3_000_00 },
        { categoryId: snacks.id, amountMinor: 1_00 },
      ],
    }),
  );
  const afterBulk = await db.select().from(financeBudgets).where(eq(financeBudgets.userId, userId));
  report(
    bulkRefused !== null &&
      afterBulk.length === beforeBulk &&
      afterBulk.some((row) => row.categoryId === travel.id && row.month === null && Number(row.amountMinor) === 2_000_00),
    "edit all with one invalid row writes nothing",
  );
  await setBudgetsBulkCore(userId, {
    scope: "default",
    month: null,
    items: [
      { categoryId: travel.id, amountMinor: 3_000_00 },
      { categoryId: food.id, amountMinor: 9_500_00 },
    ],
  });
  const bulked = await db.select().from(financeBudgets).where(and(eq(financeBudgets.userId, userId)));
  report(
    bulked.some((row) => row.categoryId === travel.id && row.month === null && Number(row.amountMinor) === 3_000_00) &&
      bulked.some((row) => row.categoryId === food.id && row.month === null && Number(row.amountMinor) === 9_500_00),
    "edit all saves every row together",
  );
}

async function main() {
  const stamp = createId();
  const userId = `finance-budgets-${stamp}`;
  const strangerId = `finance-budgets-other-${stamp}`;
  await db.insert(user).values([
    { id: userId, name: "Finance budgets check", email: `${userId}@example.invalid` },
    { id: strangerId, name: "Finance budgets other", email: `${strangerId}@example.invalid` },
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
