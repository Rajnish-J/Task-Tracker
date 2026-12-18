// Checks the recurring write path against a live database (finance spec 9):
//   - a rule can be created, edited, paused, resumed and deleted;
//   - editing a rule never changes the transactions it already posted;
//   - deleting a rule keeps its posted transactions with recurringRuleId NULL
//     and removes its occurrences;
//   - resuming moves the start to the current month (no back-fill);
//   - references are checked: another user's account or category is refused as
//     not found, a category of the wrong kind or a transfer to itself is refused;
//   - another user's rule can't be edited, paused or deleted.
// Works inside temporary users (finance-recurring-<id>@example.invalid) whose
// rows cascade away; they are deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:recurring   (after npm run db:finance)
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
import {
  createRuleCore,
  deleteRuleCore,
  generateAutoOccurrencesCore,
  pauseRuleCore,
  postOccurrenceCore,
  resumeRuleCore,
  updateRuleCore,
} from "@/lib/finance/mutations";
import { getRecurringPageForUser } from "@/lib/finance/recurring-queries";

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

const TODAY = "2026-12-15";

async function run(userId: string, strangerId: string) {
  const [bank, wallet] = await db
    .insert(financeAccounts)
    .values([
      { userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 50_000_00, openingDate: "2026-10-01" },
      { userId, name: "Wallet", nameNormalized: "wallet", type: "wallet", openingBalanceMinor: 0, openingDate: "2026-10-01" },
    ])
    .returning();
  const [theirAccount] = await db
    .insert(financeAccounts)
    .values({ userId: strangerId, name: "Theirs", nameNormalized: "theirs", type: "bank", openingBalanceMinor: 0, openingDate: "2026-10-01" })
    .returning();
  const [music, salary] = await db
    .insert(financeCategories)
    .values([
      { userId, kind: "expense", name: "Music", nameNormalized: "music" },
      { userId, kind: "income", name: "Salary", nameNormalized: "salary" },
    ])
    .returning();
  const [theirCategory] = await db
    .insert(financeCategories)
    .values({ userId: strangerId, kind: "expense", name: "Theirs", nameNormalized: "theirs" })
    .returning();

  const base = {
    kind: "expense" as const,
    amountMinor: 119_00,
    accountId: bank.id,
    categoryId: music.id,
    description: "Spotify",
    dayOfMonth: 27,
    startMonth: "2026-10" as const,
    endMonth: null,
    mode: "confirm" as const,
  };
  const load = async (id: string) =>
    (await db.select().from(financeRecurringRules).where(eq(financeRecurringRules.id, id)))[0];

  // --- Create, edit -----------------------------------------------------------
  const { id } = await createRuleCore(userId, base);
  const created = await load(id);
  report(created?.amountMinor === 119_00 && created.startMonth === "2026-10-01" && created.dayOfMonth === 27, "a rule is created");

  // A posted item, then edit the rule.
  const posted = await postOccurrenceCore(userId, { ruleId: id, month: "2026-11" }, TODAY);
  await updateRuleCore(userId, { ...base, id, amountMinor: 149_00, description: "Spotify Duo", dayOfMonth: 5 });
  const edited = await load(id);
  report(edited?.amountMinor === 149_00 && edited.dayOfMonth === 5 && edited.description === "Spotify Duo", "the rule is edited");
  const [txn] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, posted.transactionId));
  report(
    txn.amountMinor === 119_00 && txn.occurredOn === "2026-11-27" && txn.description === "Spotify",
    "editing a rule leaves its posted transaction unchanged",
  );

  // --- Pause, resume ----------------------------------------------------------
  await pauseRuleCore(userId, { id });
  report((await load(id))?.pausedAt !== null, "pausing sets pausedAt");
  await resumeRuleCore(userId, { id }, TODAY);
  const resumed = await load(id);
  report(resumed?.pausedAt === null && resumed.startMonth === "2026-12-01", "resuming starts from the current month", `start ${resumed?.startMonth}`);

  // --- Refusals ---------------------------------------------------------------
  const foreignAccount = await rejects(createRuleCore(userId, { ...base, accountId: theirAccount.id }));
  report(foreignAccount?.code === "not_found", "another user's account is refused as not found");
  const foreignCategory = await rejects(createRuleCore(userId, { ...base, categoryId: theirCategory.id }));
  report(foreignCategory?.code === "not_found", "another user's category is refused as not found");
  const wrongKind = await rejects(createRuleCore(userId, { ...base, categoryId: salary.id }));
  report(wrongKind?.fieldErrors.categoryId !== undefined, "an income category can't back an expense rule");
  const selfTransfer = await rejects(
    createRuleCore(userId, { kind: "transfer", amountMinor: 1_00, accountId: bank.id, toAccountId: bank.id, dayOfMonth: 1, startMonth: "2026-12", endMonth: null, mode: "confirm" }),
  );
  report(selfTransfer !== null, "a transfer to the same account is refused");
  const transfer = await createRuleCore(userId, { kind: "transfer", amountMinor: 1_000_00, accountId: bank.id, toAccountId: wallet.id, dayOfMonth: 1, startMonth: "2026-12", endMonth: null, mode: "auto" });
  report((await load(transfer.id))?.categoryId === null, "a transfer rule has no category");

  // --- Another user's rule ----------------------------------------------------
  const theirs = await rejects(deleteRuleCore(strangerId, { id }));
  report(theirs?.code === "not_found" && (await load(id)) !== undefined, "another user can't delete the rule");
  report((await rejects(pauseRuleCore(strangerId, { id })))?.code === "not_found", "another user can't pause the rule");
  report((await rejects(updateRuleCore(strangerId, { ...base, id, accountId: theirAccount.id, categoryId: theirCategory.id })))?.code === "not_found", "another user can't edit the rule");

  // --- Delete -----------------------------------------------------------------
  await deleteRuleCore(userId, { id });
  const [kept] = await db.select().from(financeTransactions).where(eq(financeTransactions.id, posted.transactionId));
  report(kept !== undefined && kept.recurringRuleId === null, "deleting a rule keeps its posted transaction, unlinked");
  report(
    (await db.select().from(financeRecurringOccurrences).where(eq(financeRecurringOccurrences.ruleId, id))).length === 0,
    "its occurrences are removed",
  );

  // --- Auto generation --------------------------------------------------------
  const postedBy = async (ruleId: string) =>
    (await db.select().from(financeTransactions).where(eq(financeTransactions.recurringRuleId, ruleId))).length;
  const occurrencesOf = async (ruleId: string) =>
    (await db.select().from(financeRecurringOccurrences).where(eq(financeRecurringOccurrences.ruleId, ruleId))).length;

  // The 1st-of-month Bank → Wallet transfer made above is an auto rule from
  // December; salary starts in October, so it has two missed months too.
  const salaryRule = await createRuleCore(userId, {
    kind: "income", amountMinor: 50_000_00, accountId: bank.id, categoryId: salary.id,
    description: "Salary", dayOfMonth: 1, startMonth: "2026-10", endMonth: null, mode: "auto",
  });
  const counts = await Promise.all(Array.from({ length: 6 }, () => generateAutoOccurrencesCore(userId, TODAY)));
  report(counts.reduce((a, b) => a + b, 0) === 4, "six concurrent runs post each item once", `posted ${counts.join("+")}`);
  report((await postedBy(salaryRule.id)) === 3 && (await occurrencesOf(salaryRule.id)) === 3, "the salary rule posted Oct, Nov and Dec", `${await postedBy(salaryRule.id)}`);
  report((await postedBy(transfer.id)) === 1, "the December transfer posted once");
  report((await generateAutoOccurrencesCore(userId, TODAY)) === 0, "a later run posts nothing");

  // A paused rule produces nothing, and resumed it doesn't back-fill.
  const rent = await createRuleCore(userId, {
    kind: "expense", amountMinor: 9_000_00, accountId: bank.id, categoryId: music.id,
    description: "Rent", dayOfMonth: 2, startMonth: "2026-09", endMonth: null, mode: "auto",
  });
  await pauseRuleCore(userId, { id: rent.id });
  report((await generateAutoOccurrencesCore(userId, TODAY)) === 0 && (await postedBy(rent.id)) === 0, "a paused rule posts nothing");
  await resumeRuleCore(userId, { id: rent.id }, TODAY);
  report((await generateAutoOccurrencesCore(userId, TODAY)) === 1 && (await postedBy(rent.id)) === 1, "a resumed rule posts only the current month");

  // An auto rule on an archived account is left for the user to confirm.
  const archivedAccount = (
    await db
      .insert(financeAccounts)
      .values({ userId, name: "Old", nameNormalized: "old", type: "bank", openingBalanceMinor: 0, openingDate: "2026-10-01", archivedAt: new Date() })
      .returning()
  )[0];
  await db.insert(financeRecurringRules).values({
    userId, kind: "expense", accountId: archivedAccount.id, categoryId: music.id, amountMinor: 5_00,
    dayOfMonth: 1, startMonth: "2026-12-01", mode: "auto",
  });
  report((await generateAutoOccurrencesCore(userId, TODAY)) === 0, "an auto rule on an archived account is not posted");

  // --- Suggestions ------------------------------------------------------------
  const [phone] = await db
    .insert(financeCategories)
    .values({ userId, kind: "expense", name: "Phone", nameNormalized: "phone" })
    .returning();
  await db.insert(financeTransactions).values(
    ["2026-09-27", "2026-10-26", "2026-11-28", "2026-12-26"].flatMap((occurredOn) => [
      { userId, kind: "expense", accountId: bank.id, categoryId: phone.id, amountMinor: 299_00, occurredOn, description: "Mobile recharge" },
      { userId, kind: "expense", accountId: bank.id, categoryId: phone.id, amountMinor: occurredOn < "2026-11" ? 50_00 : 900_00, occurredOn: occurredOn.slice(0, 8) + "10", description: "Cab" },
    ]),
  );
  const page = await getRecurringPageForUser(db, userId, TODAY);
  const names = page.suggestions.map((s) => s.description);
  report(names.includes("Mobile recharge"), "a payment seen in 3+ months is suggested", names.join(", "));
  report(!names.includes("Cab"), "a payment whose amount varies a lot is not suggested");
  await createRuleCore(userId, {
    kind: "expense", amountMinor: 299_00, accountId: bank.id, categoryId: phone.id,
    description: "mobile recharge", dayOfMonth: 27, startMonth: "2027-01", endMonth: null, mode: "confirm",
  });
  const after = await getRecurringPageForUser(db, userId, TODAY);
  report(!after.suggestions.some((s) => s.description === "Mobile recharge"), "a payment that already has a rule is not suggested again");
}

async function main() {
  const stamp = createId();
  const userId = `finance-recurring-${stamp}`;
  const strangerId = `finance-recurring-other-${stamp}`;
  await db.insert(user).values([
    { id: userId, name: "Finance recurring check", email: `${userId}@example.invalid` },
    { id: strangerId, name: "Finance recurring other", email: `${strangerId}@example.invalid` },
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
