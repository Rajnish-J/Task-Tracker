// Checks the Months page and month statement against a live database (finance
// spec 6):
//   - on the chain, every month's Carried forward equals the previous month's
//     Remaining, in total and per account; gap months collapse into one row;
//   - a month statement balances: opening + activity = closing, and the last
//     running balance equals the ledger's closing, for all accounts and for
//     each account (a transfer is neutral in total, −/+ per side);
//   - editing an old row moves the opening of every later month;
//   - the carried-forward drill-down adds up exactly to the carried value;
//   - every read is scoped to the user.
// Works inside one temporary user (finance-months-<id>@example.invalid) whose
// rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:months   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeCategories, financeTransactions, user } from "@/lib/db/schema";
import { explainCarryForward } from "@/lib/finance/carry-forward";
import { summarise, type Ledger } from "@/lib/finance/ledger";
import { getLedgerAccounts, getLedgerForUser, historyStartOf } from "@/lib/finance/ledger-queries";
import { addMonths, monthBounds, type MonthKey } from "@/lib/finance/month";
import { buildChainRows, buildStatement } from "@/lib/finance/months";
import { getTransactionsForUser } from "@/lib/finance/transaction-queries";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const CURRENT: MonthKey = "2026-12";

async function statementRows(userId: string, month: MonthKey, accountId: string | null) {
  const { from, to } = monthBounds(month);
  const page = await getTransactionsForUser(
    db,
    userId,
    { from, to, month, isCustomRange: false, isAllTime: false, kinds: [], accountIds: accountId ? [accountId] : [], categoryIds: [], q: "" },
    null,
    10_000,
  );
  return page.rows;
}

// Carried forward = the previous month's remaining, plus any opening balance
// that begins in this month (an account opened mid-history). The drill-down
// explains that second part, so it is the only allowed difference.
function chainLinks(months: Ledger["total"], opensIn: ReadonlyMap<string, number>): boolean {
  return months.every((row, i) => i === 0 || row.opening === months[i - 1].closing + (opensIn.get(row.month) ?? 0));
}

async function run(userId: string) {
  const [food, salary] = await db
    .insert(financeCategories)
    .values([
      { userId, kind: "expense", name: "Food", nameNormalized: "food" },
      { userId, kind: "income", name: "Salary", nameNormalized: "salary" },
    ])
    .returning();
  const [bank, cash] = await db
    .insert(financeAccounts)
    .values([
      { userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 2_000_00, openingDate: "2026-08-01" },
      { userId, name: "Cash", nameNormalized: "cash", type: "cash", openingBalanceMinor: 500_00, openingDate: "2026-10-05" },
    ])
    .returning();

  const t = (
    kind: "income" | "expense" | "transfer" | "adjustment",
    accountId: string,
    amountMinor: number,
    occurredOn: string,
    extra: { categoryId?: string; toAccountId?: string } = {},
  ) => ({ userId, kind, accountId, amountMinor, occurredOn, categoryId: extra.categoryId ?? null, toAccountId: extra.toAccountId ?? null });

  // Aug and Oct–Dec have activity; Sep has none (a gap month).
  await db.insert(financeTransactions).values([
    t("income", bank.id, 10_000_00, "2026-08-01", { categoryId: salary.id }),
    t("expense", bank.id, 3_000_00, "2026-08-10", { categoryId: food.id }),
    t("expense", bank.id, 1_200_00, "2026-10-03", { categoryId: food.id }),
    t("transfer", bank.id, 700_00, "2026-10-12", { toAccountId: cash.id }),
    t("adjustment", cash.id, -50_00, "2026-10-20"),
    t("income", bank.id, 10_000_00, "2026-11-01", { categoryId: salary.id }),
    t("expense", cash.id, 150_00, "2026-11-15", { categoryId: food.id }),
    t("expense", bank.id, 400_00, "2026-12-02", { categoryId: food.id }),
  ]);

  const load = (accountIds?: string[]) =>
    getLedgerForUser(db, userId, { from: "2026-08", to: CURRENT, accountIds, currentMonth: CURRENT });

  // --- The chain ---------------------------------------------------------------
  const ledger = await load();
  const ledgerAccounts = await getLedgerAccounts(db, userId);
  report(ledger.total.length === 5, "the chain runs from the first month to the current one", `${ledger.total.length} months`);
  const opensIn = (accountId?: string) => {
    const map = new Map<string, number>();
    for (const a of ledgerAccounts) {
      if (accountId && a.accountId !== accountId) continue;
      if (a.openingMonth) map.set(a.openingMonth, (map.get(a.openingMonth) ?? 0) + a.openingBalanceMinor);
    }
    return map;
  };
  report(chainLinks(ledger.total, opensIn()), "every month's carried forward equals the previous month's remaining (plus openings that begin there)");
  for (const [name, id] of [["Bank", bank.id], ["Cash", cash.id]] as const) {
    report(chainLinks(ledger.byAccount[id], opensIn(id)), `the ${name} chain links the same way`);
  }
  report(
    ledger.total[1].opening === ledger.total[0].closing && ledger.total[3].opening === ledger.total[2].closing,
    "months with no new opening balance link exactly: carried forward = previous remaining",
  );
  const rows = buildChainRows(ledger.total);
  const gaps = rows.filter((row) => row.type === "gap");
  report(
    gaps.length === 1 && gaps[0].type === "gap" && gaps[0].from === "2026-09" && gaps[0].carried === ledger.total[1].closing,
    "September collapses into one no-activity row carrying the balance through",
  );
  const start = historyStartOf(await getLedgerAccounts(db, userId));
  report(start === "2026-08", "history starts at the first month", String(start));

  // --- Statements balance -------------------------------------------------------
  let balanced = true;
  for (const month of ledger.total.map((m) => m.month)) {
    const lm = ledger.total.find((m) => m.month === month)!;
    const statement = buildStatement(lm.opening, await statementRows(userId, month, null), null);
    const newest = statement.days[0]?.items[0];
    if (statement.closing !== lm.closing || (newest && newest.balanceAfter !== lm.closing)) balanced = false;
  }
  report(balanced, "every all-accounts statement closes where the ledger closes, last running balance included");

  let accountsBalanced = true;
  for (const id of [bank.id, cash.id]) {
    for (const lm of ledger.byAccount[id]) {
      const statement = buildStatement(lm.opening, await statementRows(userId, lm.month, id), id);
      if (statement.closing !== lm.closing) accountsBalanced = false;
    }
  }
  report(accountsBalanced, "every per-account statement closes where that account's ledger closes");

  const october = await statementRows(userId, "2026-10", null);
  const octStatement = buildStatement(ledger.total[2].opening, october, null);
  const transfer = octStatement.days.flatMap((d) => d.items).find((i) => i.row.kind === "transfer");
  report(transfer?.effectMinor === 0, "a transfer has no net effect on the all-accounts statement");
  const octBank = buildStatement(ledger.byAccount[bank.id][2].opening, await statementRows(userId, "2026-10", bank.id), bank.id);
  const octCash = buildStatement(ledger.byAccount[cash.id][2].opening, await statementRows(userId, "2026-10", cash.id), cash.id);
  report(octBank.transfersOutMinor === 700_00 && octCash.transfersInMinor === 700_00, "the transfer is − on Bank and + on Cash");
  report(octStatement.adjustments.length === 1 && octStatement.adjustmentsMinor === -50_00, "the October adjustment is listed separately");

  // --- The drill-down adds up ---------------------------------------------------
  const accounts = ledgerAccounts;
  const explainOf = (index: number) =>
    explainCarryForward({
      month: ledger.total[index].month,
      previous: index > 0 ? ledger.total[index - 1] : null,
      current: ledger.total[index],
      accountOpenings: Object.fromEntries(Object.entries(ledger.byAccount).map(([id, ms]) => [id, ms[index].opening])),
      accounts: accounts.map((a) => ({
        id: a.accountId,
        name: a.name,
        archived: a.archived,
        openingMonth: a.openingMonth,
        openingDate: a.openingDate,
        openingBalanceMinor: a.openingBalanceMinor,
      })),
      adjustments: [],
    });
  let adds = true;
  for (let i = 0; i < ledger.total.length; i++) {
    const e = explainOf(i);
    const accountSum = e.accounts.reduce((s, a) => s + a.carriedMinor, 0);
    if (e.carriedMinor !== (e.previous?.closingMinor ?? 0) + e.startingTotalMinor || accountSum !== e.carriedMinor) adds = false;
  }
  report(adds, "for every month, previous closing + new opening balances = carried forward = Σ accounts");
  report(
    explainOf(2).startingBalances.length === 1 && explainOf(2).startingBalances[0].accountName === "Cash",
    "Cash's opening balance is explained in October, the month it starts",
  );

  // --- An old edit moves every later opening -------------------------------------
  const before = ledger.total.map((m) => m.opening);
  const [aug] = await db.select().from(financeTransactions).where(eq(financeTransactions.userId, userId)).limit(1);
  await db.update(financeTransactions).set({ amountMinor: aug.amountMinor + 100_00 }).where(eq(financeTransactions.id, aug.id));
  const edited = await load();
  const delta = aug.kind === "expense" ? -100_00 : 100_00;
  const monthIndex = ledger.total.findIndex((m) => m.month === aug.occurredOn.slice(0, 7));
  report(
    edited.total.every((m, i) => (i <= monthIndex ? m.opening === before[i] : m.opening === before[i] + delta)),
    "editing an old row changes the opening of every later month and no earlier one",
  );
  report(
    chainLinks(edited.total, opensIn()) && summarise(edited.total[4]).remaining === ledger.total[4].closing + delta,
    "the chain still links after the edit",
  );

  // --- Ownership -----------------------------------------------------------------
  const stranger = `finance-months-nobody-${createId()}`;
  report((await statementRows(stranger, "2026-10", null)).length === 0, "another user sees none of these statement rows");
  const strangerLedger = await getLedgerForUser(db, stranger, { from: "2026-08", to: CURRENT, currentMonth: CURRENT });
  report(Object.keys(strangerLedger.byAccount).length === 0, "another user's ledger holds none of these accounts");
  report(addMonths("2026-08", 4) === CURRENT, "month arithmetic agrees with the range");
}

async function main() {
  const userId = `finance-months-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance months check", email: `${userId}@example.invalid` });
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
