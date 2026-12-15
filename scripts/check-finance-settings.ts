// Checks finance spec 11 (setup, settings, categories, export) against a live
// database. Works inside one temporary user (finance-settings-<id>@example.invalid)
// whose rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:settings   (after npm run db:finance)
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeCategories, financeSettings, user } from "@/lib/db/schema";
import { DEFAULT_CATEGORIES, categoryKey } from "@/lib/finance/default-categories";
import { FinanceValidationError } from "@/lib/finance/errors";
import { completeFinanceSetupCore } from "@/lib/finance/mutations";
import { completeSetupSchema } from "@/lib/finance/schemas";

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

async function run(userId: string) {
  await setupSection(userId);
  // Later sections (settings, categories, export) are added with their commits.
  void rejects;
}

async function main() {
  const userId = `finance-settings-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance settings check", email: `${userId}@example.invalid` });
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
