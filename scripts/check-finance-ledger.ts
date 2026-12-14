// Checks the ledger SQL against a live database (finance spec 3, FT-LEDGER-02):
//   - the monthly aggregate query uses the (userId, accountId, occurredOn) index;
//   - a 24-month ledger over ~1,200 rows returns in < 150 ms;
//   - getLedgerForUser matches a brute-force, row-by-row computation;
//   - getAccountBalancesForUser agrees with the last month's closing;
//   - reconcileAccountCore posts exactly the difference, and nothing at zero.
// Works inside one temporary user (finance-ledger-<id>@example.invalid) whose
// rows cascade away; the user is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:ledger   (after npm run db:finance)
import { createId } from "@paralleldrive/cuid2";
import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeTransactions, user } from "@/lib/db/schema";
import type { TransactionKind } from "@/lib/finance/constants";
import { categoryKey, seedDefaultCategories } from "@/lib/finance/default-categories";
import { effect, monthRange } from "@/lib/finance/ledger";
import {
  getAccountBalancesForUser,
  getLedgerAccounts,
  effectsBeforeQuery,
  getLedgerForUser,
  historyStartOf,
  ledgerAccountsQuery,
  monthlyAggregatesQuery,
} from "@/lib/finance/ledger-queries";
import { addMonths, monthBounds, type MonthKey } from "@/lib/finance/month";
import { reconcileAccountCore } from "@/lib/finance/mutations";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// Deterministic pseudo-random numbers (mulberry32), so every run inserts the
// same rows.
function rng(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type Row = {
  kind: TransactionKind;
  accountId: string;
  toAccountId: string | null;
  amountMinor: number;
  occurredOn: string;
};

const FROM: MonthKey = "2024-11";
const TO: MonthKey = addMonths(FROM, 23);

async function run(userId: string) {
  const categories = await db.transaction((tx) => seedDefaultCategories(tx, userId));
  const firstOf = (kind: "income" | "expense") => {
    for (const [key, id] of categories) if (key.startsWith(`${kind}:`) && !key.includes("›")) return id;
    throw new Error(`no ${kind} category seeded`);
  };
  const salary = categories.get(categoryKey("income", "Salary")) ?? firstOf("income");
  const spend = firstOf("expense");

  const [bank, cash, wallet] = await db
    .insert(financeAccounts)
    .values([
      { userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 25_000_00, openingDate: "2024-11-01" },
      { userId, name: "Cash", nameNormalized: "cash", type: "cash", openingBalanceMinor: 3_000_00, openingDate: "2025-08-01" },
      // No openingDate: the opening applies from its first transaction.
      { userId, name: "Wallet", nameNormalized: "wallet", type: "wallet", openingBalanceMinor: 500_00 },
    ])
    .returning();

  const random = rng(20261214);
  const rows: Row[] = [];
  for (const month of monthRange(FROM, TO)) {
    // A gap: no rows at all in these months.
    if (month === "2025-03" || month === "2025-04") continue;
    const { to } = monthBounds(month);
    const lastDay = Number(to.slice(8));
    const day = () => `${month}-${String(1 + Math.floor(random() * lastDay)).padStart(2, "0")}`;
    rows.push({ kind: "income", accountId: bank.id, toAccountId: null, amountMinor: 40_000_00, occurredOn: `${month}-01` });
    for (let i = 0; i < 52; i += 1) {
      const fromCash = month >= "2025-08" && random() < 0.3;
      const fromWallet = month >= "2025-01" && random() < 0.1;
      rows.push({
        kind: "expense",
        accountId: fromWallet ? wallet.id : fromCash ? cash.id : bank.id,
        toAccountId: null,
        amountMinor: 50 + Math.floor(random() * 3_000_00),
        occurredOn: day(),
      });
    }
    if (month >= "2025-08") {
      rows.push({ kind: "transfer", accountId: bank.id, toAccountId: cash.id, amountMinor: 5_000_00, occurredOn: day() });
    }
    if (month === "2025-01") {
      rows.push({ kind: "transfer", accountId: bank.id, toAccountId: wallet.id, amountMinor: 2_000_00, occurredOn: day() });
    }
    if (random() < 0.15) {
      const amount = Math.floor((random() - 0.5) * 20_000_00) || 1;
      rows.push({ kind: "adjustment", accountId: bank.id, toAccountId: null, amountMinor: amount, occurredOn: day() });
    }
  }
  // Rows before and after the range must not leak in.
  rows.push({ kind: "income", accountId: bank.id, toAccountId: null, amountMinor: 1_000_00, occurredOn: "2024-10-15" });

  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(financeTransactions).values(
      rows.slice(i, i + 500).map((row) => ({
        userId,
        ...row,
        categoryId: row.kind === "income" ? salary : row.kind === "expense" ? spend : null,
      })),
    );
  }
  report(rows.length >= 1_000, "inserted a ~1,200-row fixture", `${rows.length} rows over 24 months`);

  // --- Index use and server time -------------------------------------------
  // The ledger is three queries run in parallel. Their summed server-side
  // execution time is what the < 150 ms budget is about; the wall-clock time
  // from this machine adds one network round trip, reported next to a bare
  // `select 1` so the two can be told apart.
  await db.execute(sql`analyze "FinanceTransaction"`);
  const ledgerQueries = [
    ["monthly aggregates", monthlyAggregatesQuery(userId, { from: FROM, to: TO })],
    // A sparse account: for one holding most rows (Bank) the planner rightly
    // prefers the (userId, occurredOn) index.
    ["per-account aggregates", monthlyAggregatesQuery(userId, { from: FROM, to: TO, accountIds: [wallet.id] })],
    ["balances before the range", effectsBeforeQuery(userId, { before: monthBounds(FROM).from })],
    ["account openings", ledgerAccountsQuery(userId)],
  ] as const;
  let serverMs = 0;
  for (const [label, query] of ledgerQueries) {
    const plan = await db.transaction(async (tx) => {
      // A 1,000-row table is small enough that a sequential scan is cheaper;
      // turn it off to see the plan the index gives at real-history sizes.
      await tx.execute(sql`set local enable_seqscan = off`);
      return tx.execute<{ "QUERY PLAN": string }>(sql`explain analyze ${query}`);
    });
    const lines = plan.rows.map((row) => row["QUERY PLAN"]);
    const indexes = [...new Set(lines.flatMap((line) => /(?:using|Index Scan on) "?((?:FinanceTransaction|FinanceAccount)_\w+)"?/.exec(line)?.[1] ?? []))];
    const execution = Number(/Execution Time: ([\d.]+)/.exec(lines.join("\n"))?.[1] ?? NaN);
    if (label !== "per-account aggregates") serverMs += execution;
    const transactionScans = lines.filter((line) => /Scan.* on "FinanceTransaction"/.test(line));
    report(
      transactionScans.length > 0 && transactionScans.every((line) => /Index|Bitmap Heap/.test(line)),
      `${label}: FinanceTransaction is read through a user-scoped index`,
      `${indexes.join(", ") || "no index"}; ${execution.toFixed(2)} ms`,
    );
    if (label === "per-account aggregates") {
      report(
        indexes.includes("FinanceTransaction_userId_accountId_occurredOn_idx") &&
          indexes.includes("FinanceTransaction_userId_toAccountId_occurredOn_idx"),
        "an account filter uses the (userId, accountId|toAccountId, occurredOn) indexes",
      );
    }
  }
  report(serverMs < 150, "24-month ledger: server execution < 150 ms", `${serverMs.toFixed(2)} ms summed`);

  await getLedgerForUser(db, userId, { from: FROM, to: TO }); // warm-up
  const median = async (fn: () => Promise<unknown>) => {
    const timings: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const started = performance.now();
      await fn();
      timings.push(performance.now() - started);
    }
    return timings.sort((x, y) => x - y)[2];
  };
  const wall = await median(() => getLedgerForUser(db, userId, { from: FROM, to: TO }));
  const roundTrip = await median(() => db.execute(sql`select 1`));
  console.log(
    `INFO 24-month ledger wall-clock ${wall.toFixed(0)} ms from here; a bare select 1 takes ${roundTrip.toFixed(0)} ms`,
  );

  // --- Brute force -------------------------------------------------------------
  const ledger = await getLedgerForUser(db, userId, { from: FROM, to: TO });
  const accounts = await getLedgerAccounts(db, userId);
  let mismatches = 0;
  for (const account of accounts) {
    for (const [index, month] of monthRange(FROM, TO).entries()) {
      const end = monthBounds(month).to;
      let closing =
        account.openingMonth === null || account.openingMonth <= month ? account.openingBalanceMinor : 0;
      let income = 0;
      let expense = 0;
      for (const row of rows) {
        if (row.occurredOn > end) continue;
        if (row.accountId === account.accountId) closing += effect(row.kind, row.amountMinor, "from");
        if (row.toAccountId === account.accountId) closing += effect(row.kind, row.amountMinor, "to");
        if (row.accountId === account.accountId && row.occurredOn.startsWith(month)) {
          if (row.kind === "income") income += row.amountMinor;
          if (row.kind === "expense") expense += row.amountMinor;
        }
      }
      const got = ledger.byAccount[account.accountId][index];
      if (got.closing !== closing || got.income !== income || got.expense !== expense) {
        mismatches += 1;
        if (mismatches <= 3) {
          console.log(`  ${account.name} ${month}: closing ${got.closing} vs ${closing}, income ${got.income} vs ${income}, expense ${got.expense} vs ${expense}`);
        }
      }
    }
  }
  report(mismatches === 0, "getLedgerForUser matches a brute-force computation", `${mismatches} mismatches`);

  const gap = ledger.total.find((month) => month.month === "2025-03");
  report(
    gap !== undefined && gap.isGap && gap.opening === gap.closing,
    "a month with no rows still appears and carries the balance through",
  );
  const transfersCancel = ledger.total.every((month) => month.transfersIn === month.transfersOut);
  report(transfersCancel, "transfers cancel out in the total");

  const balances = await getAccountBalancesForUser(db, userId, monthBounds(TO).to);
  const last = ledger.total.length - 1;
  report(
    accounts.every((account) => balances[account.accountId] === ledger.byAccount[account.accountId][last].closing),
    "getAccountBalancesForUser equals the last month's closing per account",
  );

  // --- Edge rules (FT-LEDGER-03) ---------------------------------------------
  report(historyStartOf(accounts) === "2024-10", "history starts at the earliest transaction month", String(historyStartOf(accounts)));
  const clipped = await getLedgerForUser(db, userId, { from: FROM, to: TO, currentMonth: "2025-06" });
  report(
    clipped.total.length === monthRange(FROM, "2025-06").length && clipped.total.at(-1)?.isInProgress === true,
    "months after the current month are not built; the current month is in progress",
  );

  // --- Reconcile (FT-LEDGER-04) -----------------------------------------------
  const onDate = "2026-02-14";
  const today = monthBounds(TO).to;
  const balanceOn = async () => (await getAccountBalancesForUser(db, userId, onDate, [bank.id]))[bank.id];
  const monthOf = async () =>
    (await getLedgerForUser(db, userId, { from: "2026-02", to: "2026-02", accountIds: [bank.id] })).byAccount[bank.id][0];
  const computed = await balanceOn();
  const before = await monthOf();
  const same = await reconcileAccountCore(userId, { accountId: bank.id, onDate, actualBalanceMinor: computed }, today);
  report(same.transactionId === null && same.differenceMinor === 0, "reconciling to the computed value creates nothing");
  const target = 60_000_00;
  const posted = await reconcileAccountCore(
    userId,
    { accountId: bank.id, onDate, actualBalanceMinor: target, note: "check" },
    today,
  );
  report(
    posted.transactionId !== null && (await balanceOn()) === target,
    "after reconciling, the balance on that date equals the entered value exactly",
    `difference ${posted.differenceMinor}`,
  );
  const after = await monthOf();
  report(
    after.income === before.income && after.expense === before.expense &&
      after.adjustments === before.adjustments + posted.differenceMinor,
    "income and spent are unchanged by the adjustment; only adjustments and closing move",
  );
  await db.update(financeAccounts).set({ archivedAt: new Date() }).where(eq(financeAccounts.id, wallet.id));
  const rejects = async (fn: () => Promise<unknown>) => fn().then(() => false, () => true);
  report(
    await rejects(() => reconcileAccountCore(userId, { accountId: wallet.id, onDate, actualBalanceMinor: 0 }, today)),
    "reconciling an archived account is rejected",
  );
  report(
    await rejects(() =>
      reconcileAccountCore(userId, { accountId: bank.id, onDate: "2026-11-01", actualBalanceMinor: 0 }, today),
    ),
    "a future date is rejected",
  );
  report(
    await rejects(() =>
      reconcileAccountCore(`finance-ledger-nobody-${createId()}`, { accountId: bank.id, onDate, actualBalanceMinor: 0 }, today),
    ),
    "another user can't reconcile this account",
  );

  // --- Ownership ---------------------------------------------------------------
  const other = await getLedgerForUser(db, `finance-ledger-nobody-${createId()}`, { from: FROM, to: TO });
  report(Object.keys(other.byAccount).length === 0, "another user id sees none of these rows");
}

async function main() {
  const userId = `finance-ledger-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance ledger check", email: `${userId}@example.invalid` });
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
