// Checks finance spec 11 (setup, settings, categories, export) against a live
// database. Works inside one temporary user (finance-settings-<id>@example.invalid)
// whose rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:settings   (after npm run db:finance)
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeCategories, financeSettings, financeTransactions, user } from "@/lib/db/schema";
import { DEFAULT_CATEGORIES, categoryKey } from "@/lib/finance/default-categories";
import { FinanceValidationError } from "@/lib/finance/errors";
import {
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
  const [category] = await db.select().from(financeCategories).where(eq(financeCategories.userId, userId)).limit(1);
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

async function run(userId: string, otherUserId: string) {
  await setupSection(userId);
  await settingsSection(userId, otherUserId);
  await categoriesSection(userId);
  // The export section is added with its commit.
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
