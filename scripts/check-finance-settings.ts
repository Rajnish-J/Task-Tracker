// Checks finance spec 11 (setup, settings, categories, export) against a live
// database. Works inside one temporary user (finance-settings-<id>@example.invalid)
// whose rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:settings   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeBudgets,
  financeCategories,
  financeCategoryMappings,
  financeSettings,
  financeTransactions,
  user,
} from "@/lib/db/schema";
import ExcelJS from "exceljs";

import { buildFinanceCsv, buildFinanceWorkbook, getExportRows } from "@/lib/finance/export";
import { getLedgerForUser } from "@/lib/finance/ledger-queries";
import { DEFAULT_CATEGORIES, categoryKey } from "@/lib/finance/default-categories";
import { FinanceValidationError } from "@/lib/finance/errors";
import {
  archiveCategoryCore,
  mergeCategoriesCore,
  previewMergeCategoriesCore,
  reorderCategoriesCore,
  unarchiveCategoryCore,
  createCategoryCore,
  createCategoryInlineCore,
  deleteCategoryCore,
  updateCategoryCore,
} from "@/lib/finance/category-mutations";
import {
  archiveAccountCore,
  completeFinanceSetupCore,
  createTransactionCore,
  deleteAllFinanceDataCore,
  setBudgetCore,
  updateFinanceSettingsCore,
} from "@/lib/finance/mutations";
import { categorySchema, completeSetupSchema, deleteAllDataSchema, updateSettingsSchema } from "@/lib/finance/schemas";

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

async function setupSection(userId: string) {
  // --- Schema ---------------------------------------------------------------
  const noAccounts = completeSetupSchema.safeParse({ mode: "fresh", accounts: [] });
  report(!noAccounts.success, "fresh setup needs at least one account");
  const twin = completeSetupSchema.safeParse({
    mode: "fresh",
    accounts: [
      { name: "Bank", type: "bank", openingBalance: "", openingDate: "2026-12-01" },
      { name: "🏦 bank", type: "bank", openingBalance: "", openingDate: "2026-12-01" },
    ],
  });
  report(!twin.success, "two accounts can't share a name (case and emoji ignored)");
  const negative = completeSetupSchema.safeParse({
    mode: "fresh",
    accounts: [{ name: "Card", type: "card", openingBalance: "-1,200", openingDate: "2026-12-01" }],
  });
  report(negative.success && negative.data.accounts[0].openingBalanceMinor === -120_000, "an opening balance may be negative");
  const imported = completeSetupSchema.safeParse({ mode: "import" });
  report(imported.success, "the import path needs no accounts");

  // --- Concurrent submits create one of everything -----------------------------
  const input = completeSetupSchema.parse({
    mode: "fresh",
    accounts: [
      { name: "Bank", type: "bank", openingBalance: "4,750", openingDate: "2026-12-01" },
      { name: "Cash", type: "cash", openingBalance: "", openingDate: "2026-12-01" },
    ],
    defaultIndex: 1,
    categoryKeys: DEFAULT_CATEGORIES.filter((category) => category.name !== "Gifts").map((category) =>
      categoryKey(category.kind, category.name),
    ),
  });
  const results = await Promise.all([completeFinanceSetupCore(userId, input), completeFinanceSetupCore(userId, input)]);
  report(results.filter((result) => !result.alreadyDone).length === 1, "two concurrent submits: exactly one does the work");
  const settings = await db.select().from(financeSettings).where(eq(financeSettings.userId, userId));
  const accounts = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  report(settings.length === 1 && settings[0].setupCompletedAt !== null, "one settings row, setup completed");
  report(accounts.length === 2, "one set of accounts", `${accounts.length} accounts`);
  const cash = accounts.find((account) => account.name === "Cash");
  report(settings[0].defaultAccountId === cash?.id, "the chosen default account is saved");
  const bank = accounts.find((account) => account.name === "Bank");
  report(bank?.openingBalanceMinor === 475_000 && bank.openingDate === "2026-12-01", "opening balance and 'as of' date are saved");

  const categories = await db.select().from(financeCategories).where(eq(financeCategories.userId, userId));
  report(!categories.some((category) => category.name === "Gifts" && category.parentId === null), "a dropped default category isn't seeded");
  report(categories.some((category) => category.name === "Food & Dining"), "kept defaults are seeded");
  report(
    categories.some((category) => category.name === "Lunch" && category.parentId !== null),
    "subcategories come with their parent",
  );

  const again = await completeFinanceSetupCore(userId, input);
  report(again.alreadyDone, "submitting again after setup changes nothing");
  const after = await db.select({ id: financeAccounts.id }).from(financeAccounts).where(eq(financeAccounts.userId, userId));
  report(after.length === 2, "…and creates no extra accounts");
}

async function settingsSection(userId: string, otherUserId: string) {
  const accounts = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  const bank = accounts.find((account) => account.name === "Bank")!;
  const cash = accounts.find((account) => account.name === "Cash")!;
  const defaultAccount = async () =>
    (await db.query.financeSettings.findFirst({ where: eq(financeSettings.userId, userId) }))?.defaultAccountId ?? null;

  await updateFinanceSettingsCore(userId, { defaultAccountId: bank.id });
  report((await defaultAccount()) === bank.id, "changing the default account saves it");

  const foreign = await rejects(updateFinanceSettingsCore(userId, { defaultAccountId: `x${createId()}` }));
  report(foreign?.code === "not_found", "another user's (or a missing) account can't be the default");
  await archiveAccountCore(userId, cash.id);
  const archived = await rejects(updateFinanceSettingsCore(userId, { defaultAccountId: cash.id }));
  report(archived?.fieldErrors.defaultAccountId !== undefined, "an archived account can't be the default");

  report(!deleteAllDataSchema.safeParse({ confirmation: "delete" }).success, "delete-all needs DELETE typed exactly");
  report(deleteAllDataSchema.safeParse({ confirmation: "DELETE" }).success, "…and accepts DELETE");
  report(!updateSettingsSchema.safeParse({ defaultAccountId: "" }).success, "an empty default account is invalid");

  // --- Delete all: only this user's finance rows, in one go ---------------------
  const category = (await db.select().from(financeCategories).where(eq(financeCategories.userId, userId))).find((row) => row.kind === "expense" && row.parentId === null)!;
  await createTransactionCore(userId, {
    kind: "expense",
    accountId: bank.id,
    occurredOn: "2026-12-02",
    amountMinor: 250_00,
    categoryId: category.id,
    description: "check",
  });
  await completeFinanceSetupCore(otherUserId, completeSetupSchema.parse({ mode: "import" }));

  const result = await deleteAllFinanceDataCore(userId);
  report(result.transactions === 1 && result.accounts === 2 && result.categories > 0, "delete-all reports what it removed", JSON.stringify(result));
  const left = {
    accounts: (await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId))).length,
    categories: (await db.select().from(financeCategories).where(eq(financeCategories.userId, userId))).length,
    transactions: (await db.select().from(financeTransactions).where(eq(financeTransactions.userId, userId))).length,
    settings: (await db.select().from(financeSettings).where(eq(financeSettings.userId, userId))).length,
  };
  report(Object.values(left).every((count) => count === 0), "delete-all leaves nothing of the user's finance data", JSON.stringify(left));
  report(Boolean(await db.query.user.findFirst({ where: eq(user.id, userId) })), "…and keeps the user");
  const other = await db.query.financeSettings.findFirst({ where: eq(financeSettings.userId, otherUserId) });
  report(other?.setupCompletedAt != null, "another user's finance data is untouched");
  // Setup starts over: it can be completed again.
  const redo = await completeFinanceSetupCore(userId, completeSetupSchema.parse({ mode: "import" }));
  report(!redo.alreadyDone, "after delete-all, setup can run again");
}

async function categoriesSection(userId: string) {
  await completeFinanceSetupCore(userId, completeSetupSchema.parse({ mode: "fresh", accounts: [{ name: "Bank", type: "bank", openingBalance: "", openingDate: "2026-12-01" }] }));
  const all = () => db.select().from(financeCategories).where(eq(financeCategories.userId, userId));
  const bank = (await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId)))[0];

  const parsed = categorySchema.safeParse({ kind: "expense", name: "   ", parentId: "" });
  report(!parsed.success, "a blank name is invalid");
  report(!categorySchema.safeParse({ kind: "expense", name: "x".repeat(61) }).success, "a name over 60 characters is invalid");

  const pets = await createCategoryCore(userId, categorySchema.parse({ kind: "expense", name: "Pets", icon: "🐶", color: "#2563eb" }));
  const dup = await rejects(createCategoryCore(userId, categorySchema.parse({ kind: "expense", name: "🐾 pets" })));
  report(dup?.fieldErrors.name !== undefined, "a sibling with the same name (case and emoji ignored) is refused");
  const sameNameOtherKind = await createCategoryCore(userId, categorySchema.parse({ kind: "income", name: "Pets" }));
  report(Boolean(sameNameOtherKind.id), "the same name under the other kind is allowed");

  const vet = await createCategoryCore(userId, categorySchema.parse({ kind: "expense", parentId: pets.id, name: "Vet" }));
  const vetRow = (await all()).find((row) => row.id === vet.id)!;
  report(vetRow.parentId === pets.id && vetRow.kind === "expense", "a subcategory is created under its parent");
  const grandchild = await rejects(createCategoryCore(userId, categorySchema.parse({ kind: "expense", parentId: vet.id, name: "Shots" })));
  report(grandchild?.fieldErrors.parentId !== undefined, "a subcategory can't be given children (two levels only)");
  const wrongKind = await rejects(createCategoryCore(userId, categorySchema.parse({ kind: "income", parentId: pets.id, name: "Odd" })));
  report(wrongKind?.fieldErrors.kind !== undefined, "a child's kind must equal its parent's");
  const sameSub = await createCategoryCore(userId, categorySchema.parse({ kind: "income", name: "Other parent" }));
  const reuse = await createCategoryCore(userId, categorySchema.parse({ kind: "income", parentId: sameSub.id, name: "Vet" }));
  report(Boolean(reuse.id), "the same subcategory name under another parent is allowed");

  await updateCategoryCore(userId, { id: pets.id, name: "Pet care", icon: "🐕", color: null });
  const renamed = (await all()).find((row) => row.id === pets.id)!;
  report(renamed.name === "Pet care" && renamed.nameNormalized === "pet care" && renamed.icon === "🐕", "renaming keeps the id and updates the name");
  const clash = await rejects(updateCategoryCore(userId, { id: pets.id, name: "Food & Dining", icon: null, color: null }));
  report(clash?.fieldErrors.name !== undefined, "renaming onto a sibling's name is refused");
  const keepSelf = await updateCategoryCore(userId, { id: pets.id, name: "PET CARE", icon: null, color: null });
  report(keepSelf.id === pets.id, "a category can change its own capitalisation");

  const again = await createCategoryInlineCore(userId, { kind: "expense", parentId: null, name: "pet care" });
  report(again.id === pets.id, "inline create returns the existing sibling instead of failing");
  const fresh = await createCategoryInlineCore(userId, { kind: "expense", parentId: null, name: "Gadgets" });
  report(fresh.id !== pets.id, "inline create makes a new category");

  // Delete: allowed only when nothing references it.
  await createTransactionCore(userId, { kind: "expense", accountId: bank.id, occurredOn: "2026-12-03", amountMinor: 900_00, categoryId: pets.id, subcategoryId: vet.id, description: "Vet visit" });
  const blocked = await rejects(deleteCategoryCore(userId, pets.id));
  report(blocked?.message.includes("1 transaction") === true, "deleting a used category is blocked, naming the count", blocked?.message);
  const blockedSub = await rejects(deleteCategoryCore(userId, vet.id));
  report(blockedSub?.message.includes("1 transaction") === true, "…and a used subcategory too");
  await deleteCategoryCore(userId, fresh.id);
  report(!(await all()).some((row) => row.id === fresh.id), "an unused category deletes");
  const stranger = await rejects(deleteCategoryCore(`finance-settings-nobody-${createId()}`, reuse.id));
  report(stranger?.code === "not_found", "another user's category is not found");
}

async function mergeSection(userId: string) {
  const all = () => db.select().from(financeCategories).where(eq(financeCategories.userId, userId));
  const byName = async (name: string, parentName?: string) => {
    const rows = await all();
    const parent = parentName ? rows.find((row) => row.name === parentName && row.parentId === null) : undefined;
    return rows.find((row) => row.name === name && row.parentId === (parent?.id ?? null) && row.kind === "expense")!;
  };
  const bank = (await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId)))[0];
  const CURRENT = "2026-12";
  const totals = async () => {
    const ledger = await getLedgerForUser(db, userId, { from: "2026-10", to: CURRENT, currentMonth: CURRENT });
    return JSON.stringify(ledger.total);
  };

  const fitness = await byName("Fitness");
  const health = await byName("Health");
  const gym = await byName("Gym fee", "Fitness");
  const diet = await byName("Diet", "Fitness");
  const medicine = await byName("Medicine", "Health");
  const healthGeneral = await byName("General", "Health");
  const add = (category: typeof fitness, sub: typeof gym | null, day: string, minor: number) =>
    createTransactionCore(userId, { kind: "expense", accountId: bank.id, occurredOn: day, amountMinor: minor, categoryId: category.id, subcategoryId: sub?.id, description: "merge check" });
  await add(fitness, gym, "2026-11-05", 1500_00);
  await add(fitness, diet, "2026-11-20", 700_00);
  await add(health, healthGeneral, "2026-12-01", 300_00);
  await add(health, medicine, "2026-12-02", 120_00);
  await setBudgetCore(userId, { categoryId: fitness.id, scope: "default", month: null, amountMinor: 3000_00 });
  await setBudgetCore(userId, { categoryId: health.id, scope: "default", month: null, amountMinor: 5000_00 });
  await setBudgetCore(userId, { categoryId: fitness.id, scope: "month", month: "2026-11", amountMinor: 900_00 });
  await db.insert(financeCategoryMappings).values({ userId, kind: "expense", sourceCategoryNormalized: "gym", categoryId: fitness.id, subcategoryId: gym.id });

  // --- Refusals -----------------------------------------------------------------
  const incomeRow = (await all()).find((row) => row.kind === "income" && row.parentId === null)!;
  report((await rejects(mergeCategoriesCore(userId, { fromId: fitness.id, intoId: fitness.id, confirmBudgets: true }))) !== null, "merging into itself is refused");
  report((await rejects(mergeCategoriesCore(userId, { fromId: fitness.id, intoId: incomeRow.id, confirmBudgets: true }))) !== null, "merging across kinds is refused");
  report((await rejects(mergeCategoriesCore(userId, { fromId: fitness.id, intoId: gym.id, confirmBudgets: true }))) !== null, "merging into its own subcategory is refused");
  report((await rejects(mergeCategoriesCore(userId, { fromId: `x${createId()}`, intoId: health.id, confirmBudgets: true })))?.code === "not_found", "a missing or foreign category is not found");

  // --- Preview and confirmation ----------------------------------------------------------
  const preview = await previewMergeCategoriesCore(userId, fitness.id, health.id);
  report(preview.transactions === 2 && preview.mappings === 1, "the preview counts transactions and mappings", JSON.stringify(preview));
  report(preview.budgetConflicts.length === 1 && preview.budgetConflicts[0].totalMinor === 8000_00 && preview.budgetsMoved === 1, "…and shows the budget that adds up and the one that moves");
  report(preview.subcategoriesMoved === 3 && preview.subcategoriesMerged === 0, "…and the subcategories that move", `${preview.subcategoriesMoved} moved`);
  const unconfirmed = await rejects(mergeCategoriesCore(userId, { fromId: fitness.id, intoId: health.id, confirmBudgets: false }));
  report(unconfirmed?.fieldErrors.confirmBudgets !== undefined, "a budget conflict needs confirmation");
  report((await all()).some((row) => row.id === fitness.id), "…and an unconfirmed merge changes nothing");

  // --- Merge: totals never change ---------------------------------------------------------
  const before = await totals();
  await mergeCategoriesCore(userId, { fromId: fitness.id, intoId: health.id, confirmBudgets: true });
  const after = await totals();
  report(before === after, "merging leaves every month's income, spent and carried forward unchanged");
  report(!(await all()).some((row) => row.id === fitness.id), "the merged category is deleted");
  const rows = await db.select().from(financeTransactions).where(eq(financeTransactions.userId, userId));
  report(rows.filter((row) => row.categoryId === health.id).length >= 4 && rows.every((row) => row.categoryId !== fitness.id), "its transactions now belong to the target");
  const gymNow = (await all()).find((row) => row.id === gym.id)!;
  report(gymNow.parentId === health.id, "its subcategories move under the target");
  const budgets = await db.select().from(financeBudgets).where(eq(financeBudgets.userId, userId));
  const healthDefault = budgets.find((row) => row.categoryId === health.id && row.month === null);
  const healthNov = budgets.find((row) => row.categoryId === health.id && row.month === "2026-11-01");
  report(healthDefault?.amountMinor === 8000_00, "budgets on both sides add up", String(healthDefault?.amountMinor));
  report(healthNov?.amountMinor === 900_00, "a budget only the merged category had moves over");
  const mapping = (await db.select().from(financeCategoryMappings).where(eq(financeCategoryMappings.userId, userId)))[0];
  report(mapping?.categoryId === health.id && mapping.subcategoryId === gym.id, "saved import mappings follow the merge");

  // --- Subcategory merges -------------------------------------------------------------------
  await mergeCategoriesCore(userId, { fromId: diet.id, intoId: medicine.id });
  const afterSub = await db.select().from(financeTransactions).where(eq(financeTransactions.userId, userId));
  report(afterSub.every((row) => row.subcategoryId !== diet.id) && afterSub.some((row) => row.subcategoryId === medicine.id && row.occurredOn === "2026-11-20"), "a subcategory merged into another moves its rows");
  await mergeCategoriesCore(userId, { fromId: gym.id, intoId: health.id });
  const plain = (await db.select().from(financeTransactions).where(eq(financeTransactions.userId, userId))).find((row) => row.occurredOn === "2026-11-05")!;
  report(plain.categoryId === health.id && plain.subcategoryId === null, "a subcategory merged into a category leaves its rows with no subcategory");
  report((await totals()) === after, "…and totals are still unchanged");

  // --- Reorder ---------------------------------------------------------------------------------
  const expenseTop = (await all()).filter((row) => row.kind === "expense" && row.parentId === null).sort((a, b) => a.sortOrder - b.sortOrder);
  const reversed = [...expenseTop].reverse().map((row) => row.id);
  await reorderCategoriesCore(userId, reversed);
  const reordered = (await all()).filter((row) => row.kind === "expense" && row.parentId === null).sort((a, b) => a.sortOrder - b.sortOrder);
  report(reordered.map((row) => row.id).join() === reversed.join(), "reordering saves the new order");
  const mixed = await rejects(reorderCategoriesCore(userId, [expenseTop[0].id, incomeRow.id]));
  report(mixed !== null, "reordering across lists is refused");
  report((await rejects(reorderCategoriesCore(userId, [expenseTop[0].id, `x${createId()}`])))?.code === "not_found", "reordering another user's category is refused");

  // --- Archive -----------------------------------------------------------------------------------
  const travel = await byName("Travel");
  const travelSub = await byName("Gifts", "Travel");
  await archiveCategoryCore(userId, travel.id);
  const archived = (await all()).filter((row) => row.id === travel.id || row.parentId === travel.id);
  report(archived.every((row) => row.archivedAt !== null), "archiving a category archives its subcategories too");
  report((await db.select().from(financeCategories).where(eq(financeCategories.id, travel.id)))[0] !== undefined, "an archived category stays in the table for history");
  const subFirst = await rejects(unarchiveCategoryCore(userId, travelSub.id));
  report(subFirst !== null, "a subcategory can't be restored before its category");
  await unarchiveCategoryCore(userId, travel.id);
  report((await all()).filter((row) => row.id === travel.id || row.parentId === travel.id).every((row) => row.archivedAt === null), "restoring brings the category and its subcategories back");
}

async function exportSection(userId: string) {
  const CURRENT = "2026-12";
  const accounts = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  const bank = accounts.find((account) => account.name === "Bank")!;
  const cash = accounts[0].id === bank.id ? (accounts[1] ?? null) : accounts[0];
  const cashAccount =
    cash ?? (await db.insert(financeAccounts).values({ userId, name: "Cash", nameNormalized: "cash", type: "cash" }).returning())[0];
  const food = (await db.select().from(financeCategories).where(eq(financeCategories.userId, userId))).find((row) => row.kind === "expense" && row.parentId === null && row.archivedAt === null)!;
  await createTransactionCore(userId, { kind: "transfer", accountId: bank.id, toAccountId: cashAccount.id, amountMinor: 500_00, occurredOn: "2026-11-10", description: "Cash conversion" });
  await createTransactionCore(userId, { kind: "income", accountId: bank.id, occurredOn: "2026-10-31", amountMinor: 70_792_00, categoryId: (await db.select().from(financeCategories).where(eq(financeCategories.userId, userId))).find((row) => row.kind === "income")!.id, description: "=SUM(A1)" });
  await createTransactionCore(userId, { kind: "expense", accountId: cashAccount.id, occurredOn: "2026-11-11", amountMinor: 17_50, categoryId: food.id, description: "Tea, with comma" });

  const range = { from: "2026-10" as const, to: CURRENT as "2026-12" };
  const rows = await getExportRows(db, userId, range);
  const all = await db.select().from(financeTransactions).where(eq(financeTransactions.userId, userId));
  report(rows.length === all.length, "the export holds every transaction in range", `${rows.length} rows`);
  report(rows.every((row, index) => index === 0 || rows[index - 1].date <= row.date), "…oldest first");
  const transfer = rows.find((row) => row.kind === "transfer");
  report(transfer?.account === "Bank" && transfer.toAccount === "Cash", "a transfer carries both account names");

  const filtered = await getExportRows(db, userId, { ...range, accountIds: [cashAccount.id] });
  report(filtered.length === 2 && filtered.every((row) => row.account === "Cash" || row.toAccount === "Cash"), "the account filter keeps rows on either side of a transfer", `${filtered.length} rows`);
  const none = await getExportRows(db, userId, { ...range, accountIds: [] });
  report(none.length === 0, "an empty account list exports nothing");
  const other = await getExportRows(db, `finance-settings-nobody-${createId()}`, range);
  report(other.length === 0, "another user's export is empty");

  // --- The workbook ---------------------------------------------------------------
  const started = Date.now();
  const buffer = await buildFinanceWorkbook(db, userId, range, CURRENT);
  const elapsed = Date.now() - started;
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer as ArrayBuffer);
  const names = book.worksheets.map((sheet) => sheet.name);
  report(names[0] === "Summary" && names.at(-1) === "All transactions", "the workbook starts with Summary and ends with All transactions", names.join(" | "));
  const monthsWithRows = new Set(rows.map((row) => row.date.slice(0, 7)));
  report(names.length - 2 === monthsWithRows.size && names.includes("Oct 2026") && names.includes("Nov 2026"), "one sheet per month that has transactions", names.join(" | "));
  report(new Set(names.map((name) => name.toLowerCase())).size === names.length && names.every((name) => name.length <= 31), "sheet names are unique and at most 31 characters");

  const ledger = await getLedgerForUser(db, userId, { ...range, currentMonth: CURRENT });
  const summary = book.getWorksheet("Summary")!;
  const header = (summary.getRow(1).values as unknown[]).slice(1);
  report(header.join("|") === "Month|Carried forward|Income|Expense|Adjustments|Remaining (closing)", "Summary has the agreed columns", header.join("|"));
  const summaryRows = ledger.total.map((month, index) => {
    const row = summary.getRow(index + 2);
    return { month: String(row.getCell(1).value), closing: Math.round(Number(row.getCell(6).value) * 100), opening: Math.round(Number(row.getCell(2).value) * 100) };
  });
  report(
    summaryRows.every((row, index) => row.month === ledger.total[index].month && row.closing === ledger.total[index].closing && row.opening === ledger.total[index].opening),
    "Summary's carried forward and Remaining equal the Months page for every month",
  );

  const nov = book.getWorksheet("Nov 2026")!;
  const novHeader = (nov.getRow(1).values as unknown[]).slice(1);
  report(novHeader.join("|") === "Date|Type|Account|Category|Sub Category|Description|Amount", "month sheets have the agreed columns", novHeader.join("|"));
  const novRows = Array.from({ length: nov.rowCount - 1 }, (_, index) => nov.getRow(index + 2));
  report(novRows.some((row) => row.getCell(2).value === "Transfer" && row.getCell(3).value === "Bank → Cash"), "a transfer shows as Transfer with Bank → Cash");
  const tea = novRows.find((row) => row.getCell(6).value === "Tea, with comma");
  report(tea !== undefined && Number(tea.getCell(7).value) === 17.5 && tea.getCell(1).value instanceof Date, "amounts are numbers (17.5) and dates are real dates");
  report(nov.views[0]?.state === "frozen" && nov.getRow(1).font?.bold === true, "the header row is bold and frozen");
  const flat = book.getWorksheet("All transactions")!;
  report(flat.rowCount - 1 === all.length && flat.getRow(2).getCell(1).value === rows[0].date, "the flat sheet has ISO dates and every row");
  report(elapsed < 3000, "a small export builds well under 3 seconds", `${elapsed} ms`);

  // --- CSV (FT-SET-06) -------------------------------------------------------------------
  const csv = await buildFinanceCsv(db, userId, range);
  const lines = csv.slice(1).split("\r\n").filter(Boolean);
  report(csv.charCodeAt(0) === 0xfeff && lines[0] === "date,kind,account,to_account,category,subcategory,description,amount", "the CSV starts with a BOM and the agreed header");
  report(lines.length - 1 === rows.length, "…and has a line per transaction", `${lines.length - 1} lines`);
  const teaLine = lines.find((line) => line.includes("Tea, with comma"));
  report(teaLine?.includes('"Tea, with comma"') === true && teaLine.endsWith(",-17.50"), "an expense is a negative decimal and a comma is quoted", teaLine);
  const formulaLine = lines.find((line) => line.includes("SUM(A1)"));
  report(formulaLine?.includes("'=SUM(A1)") === true && formulaLine.endsWith(",70792.00"), "a leading = is neutralised and income is positive", formulaLine);
  const transferLine = lines.find((line) => line.includes(",transfer,"));
  report(transferLine?.startsWith("2026-11-10,transfer,Bank,Cash,") === true && transferLine.endsWith(",-500.00"), "a transfer has both accounts and is negative", transferLine);
  const csvCash = await buildFinanceCsv(db, userId, { ...range, accountIds: [cashAccount.id] });
  report(csvCash.slice(1).split("\r\n").filter(Boolean).length - 1 === 2, "the CSV honours the account filter");
}

async function run(userId: string, otherUserId: string) {
  await setupSection(userId);
  await settingsSection(userId, otherUserId);
  await categoriesSection(userId);
  await mergeSection(userId);
  await exportSection(userId);
}

async function main() {
  const userId = `finance-settings-${createId()}`;
  const otherUserId = `finance-settings-other-${createId()}`;
  await db.insert(user).values([
    { id: userId, name: "Finance settings check", email: `${userId}@example.invalid` },
    { id: otherUserId, name: "Finance settings other", email: `${otherUserId}@example.invalid` },
  ]);
  try {
    await run(userId, otherUserId);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
    await db.delete(user).where(eq(user.id, otherUserId));
  }
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
