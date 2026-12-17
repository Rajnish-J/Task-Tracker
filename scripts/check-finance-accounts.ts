// Checks the Accounts pages' write path against a live database (finance
// spec 7):
//   - account names are unique per user, case-insensitively and ignoring emoji;
//   - the first account becomes the default account when none is set;
//   - reordering saves the order and refuses accounts that aren't the user's;
//   - the total across accounts equals the ledger's total closing;
//   - a transfer moves both accounts by the amount and leaves the total, income
//     and spent alone, and archived accounts can't take part in one;
//   - an account's own chain (the detail page / Months ?account=) carries the
//     same values as that account's slice of the all-accounts ledger;
//   - archiving keeps every month's numbers and clears the default account;
//     delete is refused with history and allowed once the account is empty;
//     "move transactions" reassigns both sides of transfers, and is refused
//     (listing the rows) when a transfer would point at itself;
//   - an opening balance of ₹4,750 on 2026-08-01 makes August's carried
//     forward ₹4,750, and the opening date can't pass the first transaction.
// Works inside one temporary user (finance-accounts-<id>@example.invalid) whose
// rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:accounts   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeCategories, financeSettings, financeTransactions, user } from "@/lib/db/schema";
import { buildAccountsOverview } from "@/lib/finance/accounts";
import { FinanceValidationError } from "@/lib/finance/errors";
import { getLedgerForUser } from "@/lib/finance/ledger-queries";
import {
  archiveAccountCore,
  createAccountCore,
  createTransactionCore,
  deleteAccountCore,
  moveAccountTransactionsCore,
  reorderAccountsCore,
  unarchiveAccountCore,
  updateAccountCore,
} from "@/lib/finance/mutations";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const CURRENT = "2026-12";

async function rejects(promise: Promise<unknown>): Promise<FinanceValidationError | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    if (error instanceof FinanceValidationError) return error;
    throw error;
  }
}

const base = { icon: null, color: null, openingBalanceMinor: 0, openingDate: null } as const;

async function run(userId: string) {
  await db.insert(financeSettings).values({ userId });
  const defaultAccount = async () =>
    (await db.query.financeSettings.findFirst({ where: eq(financeSettings.userId, userId) }))?.defaultAccountId ?? null;

  // --- Create, names, default ----------------------------------------------------
  const bank = await createAccountCore(userId, { ...base, name: "Bank", type: "bank", openingBalanceMinor: 2_000_00, openingDate: "2026-11-01" });
  report((await defaultAccount()) === bank.id, "the first account becomes the default account");
  const cash = await createAccountCore(userId, { ...base, name: "Cash", type: "cash" });
  report((await defaultAccount()) === bank.id, "a second account leaves the default alone");

  const duplicate = await rejects(createAccountCore(userId, { ...base, name: "bank", type: "bank" }));
  report(
    duplicate?.fieldErrors.name === "You already have an account named Bank",
    "creating 'bank' again is a field error naming the existing account",
    duplicate?.fieldErrors.name,
  );
  const emoji = await rejects(createAccountCore(userId, { ...base, name: "🏦 Bank", type: "bank" }));
  report(emoji !== null, "an emoji prefix doesn't make a different name");
  const rename = await rejects(updateAccountCore(userId, { ...base, id: cash.id, name: " BANK ", type: "cash" }));
  report(rename?.fieldErrors.name !== undefined, "renaming onto another account's name is refused");
  await updateAccountCore(userId, { ...base, id: bank.id, name: "BANK", type: "bank", openingBalanceMinor: 2_000_00, openingDate: "2026-11-01" });
  report(
    (await db.query.financeAccounts.findFirst({ where: eq(financeAccounts.id, bank.id) }))?.name === "BANK",
    "an account can change the case of its own name",
  );

  const stranger = await rejects(updateAccountCore(`finance-accounts-nobody-${createId()}`, { ...base, id: bank.id, name: "Mine", type: "bank" }));
  report(stranger?.code === "not_found", "another user can't edit the account");

  // --- Order -------------------------------------------------------------------------
  const savings = await createAccountCore(userId, { ...base, name: "Savings", type: "bank" });
  const order = async () =>
    (await db.select({ id: financeAccounts.id }).from(financeAccounts).where(eq(financeAccounts.userId, userId)).orderBy(asc(financeAccounts.sortOrder))).map((a) => a.id);
  report(JSON.stringify(await order()) === JSON.stringify([bank.id, cash.id, savings.id]), "new accounts go to the end of the order");
  await reorderAccountsCore(userId, [savings.id, bank.id, cash.id]);
  report(JSON.stringify(await order()) === JSON.stringify([savings.id, bank.id, cash.id]), "reordering saves the new order");
  const foreign = await rejects(reorderAccountsCore(userId, [savings.id, `x${createId()}`]));
  report(foreign?.code === "not_found", "reordering with an account that isn't yours is refused");

  // --- Total ---------------------------------------------------------------------------
  const ledger = await getLedgerForUser(db, userId, { from: "2026-11", to: CURRENT, currentMonth: CURRENT });
  const accounts = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  const overview = buildAccountsOverview(accounts, ledger, await defaultAccount());
  const sum = [...overview.active, ...overview.archived].reduce((total, card) => total + card.balance, 0);
  report(overview.total === ledger.total[ledger.total.length - 1].closing && overview.total === sum, "the total equals the ledger's closing and the cards' sum", String(overview.total));

  // --- Opening balance (FT-ACCT-02) -----------------------------------------------------
  const [food] = await db
    .insert(financeCategories)
    .values({ userId, kind: "expense", name: "Food", nameNormalized: "food" })
    .returning();
  await db.insert(financeTransactions).values({
    userId,
    kind: "expense",
    accountId: cash.id,
    amountMinor: 100_00,
    occurredOn: "2026-09-10",
    categoryId: food.id,
  });
  await updateAccountCore(userId, { ...base, id: cash.id, name: "Cash", type: "cash", openingBalanceMinor: 4_750_00, openingDate: "2026-08-01" });
  const aug = await getLedgerForUser(db, userId, { from: "2026-08", to: CURRENT, accountIds: [cash.id], currentMonth: CURRENT });
  report(aug.byAccount[cash.id][0].month === "2026-08" && aug.byAccount[cash.id][0].opening === 4_750_00, "Cash's opening of ₹4,750 on 2026-08-01 makes August's carried forward ₹4,750");
  report(aug.byAccount[cash.id][1].opening === 4_750_00, "…and September starts from it too");

  const late = await rejects(updateAccountCore(userId, { ...base, id: cash.id, name: "Cash", type: "cash", openingBalanceMinor: 4_750_00, openingDate: "2026-09-20" }));
  report(late?.fieldErrors.openingDate?.includes("Sep 10, 2026") === true, "an opening date after the first transaction is refused, naming that date", late?.fieldErrors.openingDate);
  await updateAccountCore(userId, { ...base, id: cash.id, name: "Cash", type: "cash", openingBalanceMinor: -50_00, openingDate: null });
  const cleared = await getLedgerForUser(db, userId, { from: "2026-09", to: CURRENT, accountIds: [cash.id], currentMonth: CURRENT });
  report(cleared.byAccount[cash.id][0].opening === -50_00, "a negative opening with no date counts from the first transaction", String(cleared.byAccount[cash.id][0].opening));

  // --- Transfer (FT-ACCT-03) ------------------------------------------------------------
  const month = () => getLedgerForUser(db, userId, { from: CURRENT, to: CURRENT, currentMonth: CURRENT });
  const beforeTransfer = await month();
  await createTransactionCore(userId, { kind: "transfer", accountId: bank.id, toAccountId: cash.id, amountMinor: 500_00, occurredOn: "2026-12-05", description: "Cash conversion" });
  const afterTransfer = await month();
  const [t0, t1] = [beforeTransfer.total[0], afterTransfer.total[0]];
  report(t1.closing === t0.closing, "after a transfer the total balance is unchanged");
  report(afterTransfer.byAccount[bank.id][0].closing === beforeTransfer.byAccount[bank.id][0].closing - 500_00, "the From account falls by the amount");
  report(afterTransfer.byAccount[cash.id][0].closing === beforeTransfer.byAccount[cash.id][0].closing + 500_00, "the To account rises by the amount");
  report(t1.income === t0.income && t1.expense === t0.expense, "the month's income and spent are unchanged");

  // --- Account detail chain (FT-ACCT-04) ---------------------------------------------------
  const whole = await getLedgerForUser(db, userId, { from: "2026-08", to: CURRENT, currentMonth: CURRENT });
  const own = await getLedgerForUser(db, userId, { from: "2026-08", to: CURRENT, accountIds: [cash.id], currentMonth: CURRENT });
  report(
    own.total.length === whole.byAccount[cash.id].length &&
      own.total.every((m, i) => m.opening === whole.byAccount[cash.id][i].opening && m.closing === whole.byAccount[cash.id][i].closing),
    "an account's own chain equals its slice of the all-accounts ledger",
  );

  await db.update(financeAccounts).set({ archivedAt: new Date() }).where(eq(financeAccounts.id, savings.id));
  const toArchived = await rejects(createTransactionCore(userId, { kind: "transfer", accountId: bank.id, toAccountId: savings.id, amountMinor: 1_00, occurredOn: "2026-12-06" }));
  const fromArchived = await rejects(createTransactionCore(userId, { kind: "transfer", accountId: savings.id, toAccountId: bank.id, amountMinor: 1_00, occurredOn: "2026-12-06" }));
  report(toArchived?.fieldErrors.toAccountId !== undefined && fromArchived?.fieldErrors.accountId !== undefined, "a transfer to or from an archived account is refused");
  await db.update(financeAccounts).set({ archivedAt: null }).where(eq(financeAccounts.id, savings.id));

  // --- Archive, delete, move (FT-ACCT-05) ----------------------------------------------------
  const snapshot = async () => JSON.stringify((await getLedgerForUser(db, userId, { from: "2026-08", to: CURRENT, currentMonth: CURRENT })).total);
  const before = await snapshot();
  await archiveAccountCore(userId, bank.id);
  report((await defaultAccount()) === null, "archiving the default account clears the default");
  report((await snapshot()) === before, "archiving never changes any month's numbers");
  await unarchiveAccountCore(userId, bank.id);
  report((await snapshot()) === before, "unarchiving doesn't either");

  const withHistory = await rejects(deleteAccountCore(userId, cash.id));
  report(
    /^This account has \d+ transactions\. Archive it instead, or move them to another account\.$/.test(withHistory?.message ?? ""),
    "deleting an account with history is blocked with the archive-or-move message",
    withHistory?.message,
  );
  await deleteAccountCore(userId, savings.id);
  report(!(await db.query.financeAccounts.findFirst({ where: eq(financeAccounts.id, savings.id) })), "deleting an empty account succeeds");

  const clash = await rejects(moveAccountTransactionsCore(userId, cash.id, bank.id));
  report(
    clash?.fieldErrors.toAccountId?.includes("2026-12-05") === true,
    "a move that would turn a transfer into same-account is refused, listing the rows",
    clash?.fieldErrors.toAccountId,
  );
  report((await snapshot()) === before, "…and nothing moved");

  // A dated opening stays put when the transactions leave; an undated one would follow the first transaction.
  await db.update(financeAccounts).set({ openingDate: "2026-08-01" }).where(eq(financeAccounts.id, cash.id));
  const before2 = await snapshot();
  const spare = await createAccountCore(userId, { ...base, name: "Spare", type: "wallet" });
  const moved = await moveAccountTransactionsCore(userId, cash.id, spare.id);
  const stillOnCash = await db.select({ id: financeTransactions.id }).from(financeTransactions).where(eq(financeTransactions.accountId, cash.id));
  const toCash = await db.select({ id: financeTransactions.id }).from(financeTransactions).where(eq(financeTransactions.toAccountId, cash.id));
  report(moved.moved === 2 && stillOnCash.length === 0 && toCash.length === 0, "moving reassigns both sides of transfers", `${moved.moved} moved`);
  report((await snapshot()) === before2, "a move leaves the all-accounts months unchanged");
  await deleteAccountCore(userId, cash.id);
  report(!(await db.query.financeAccounts.findFirst({ where: eq(financeAccounts.id, cash.id) })), "after the move the emptied account can be deleted");
  const archivedTarget = await createAccountCore(userId, { ...base, name: "Old", type: "other" });
  await archiveAccountCore(userId, archivedTarget.id);
  const toOld = await rejects(moveAccountTransactionsCore(userId, spare.id, archivedTarget.id));
  report(toOld?.fieldErrors.toAccountId !== undefined, "moving into an archived account is refused");
}

async function main() {
  const userId = `finance-accounts-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance accounts check", email: `${userId}@example.invalid` });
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
