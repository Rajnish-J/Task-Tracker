// Checks the Reports page's data against a live database (finance spec 10):
//   - the KPIs equal the sum of the Months rows for the same range, and the
//     last balance point equals the current balance;
//   - category totals add up to total spent (and income to total income);
//   - transfers and adjustments never count as spend, income or top spends;
//   - top spends are the biggest expenses, largest first, only expenses;
//   - adjustments in range are listed; an account filter narrows everything;
//   - every read is scoped to the user.
// Works inside one temporary user (finance-reports-<id>@example.invalid) whose
// rows cascade away; it is deleted in `finally` even when a check fails.
//
// Run with:  npm run db:finance:reports   (after npm run db:finance)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeCategories, financeTransactions, user } from "@/lib/db/schema";
import { summarise } from "@/lib/finance/ledger";
import { getLedgerForUser } from "@/lib/finance/ledger-queries";
import { monthBounds, type MonthKey } from "@/lib/finance/month";
import {
  getAdjustmentsForUser,
  getCategoryInfosForUser,
  getCategoryMonthSumsForUser,
} from "@/lib/finance/report-queries";
import { buildCategoryBreakdown, buildKpis, summariseRange } from "@/lib/finance/reports";
import { getTopExpensesForUser } from "@/lib/finance/transaction-queries";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const CURRENT: MonthKey = "2026-12";
const FROM: MonthKey = "2026-09";

async function run(userId: string) {
  const [food, rent, salary] = await db
    .insert(financeCategories)
    .values([
      { userId, kind: "expense", name: "Food", nameNormalized: "food" },
      { userId, kind: "expense", name: "Rent", nameNormalized: "rent" },
      { userId, kind: "income", name: "Salary", nameNormalized: "salary" },
    ])
    .returning();
  const [bank, cash] = await db
    .insert(financeAccounts)
    .values([
      { userId, name: "Bank", nameNormalized: "bank", type: "bank", openingBalanceMinor: 5_000_00, openingDate: "2026-09-01" },
      { userId, name: "Cash", nameNormalized: "cash", type: "cash", openingBalanceMinor: 300_00, openingDate: "2026-09-01" },
    ])
    .returning();

  const t = (
    kind: "income" | "expense" | "transfer" | "adjustment",
    accountId: string,
    amountMinor: number,
    occurredOn: string,
    extra: { categoryId?: string; toAccountId?: string } = {},
  ) => ({ userId, kind, accountId, amountMinor, occurredOn, categoryId: extra.categoryId ?? null, toAccountId: extra.toAccountId ?? null });

  // October has no activity: a gap month that stays on the chart.
  await db.insert(financeTransactions).values([
    t("income", bank.id, 20_000_00, "2026-09-01", { categoryId: salary.id }),
    t("expense", bank.id, 8_000_00, "2026-09-02", { categoryId: rent.id }),
    t("expense", cash.id, 250_00, "2026-09-10", { categoryId: food.id }),
    t("transfer", bank.id, 9_000_00, "2026-09-15", { toAccountId: cash.id }),
    t("income", bank.id, 20_000_00, "2026-11-01", { categoryId: salary.id }),
    t("expense", bank.id, 8_000_00, "2026-11-02", { categoryId: rent.id }),
    t("expense", cash.id, 900_00, "2026-11-12", { categoryId: food.id }),
    t("adjustment", cash.id, -120_00, "2026-11-20"),
    t("expense", bank.id, 450_00, "2026-12-03", { categoryId: food.id }),
    t("expense", bank.id, 99_00, "2026-12-04", { categoryId: food.id }),
  ]);

  const range = { from: FROM, to: CURRENT };
  const ledger = await getLedgerForUser(db, userId, { ...range, currentMonth: CURRENT });
  const kpis = buildKpis(ledger.total);
  const rows = summariseRange(ledger.total);

  // --- KPIs ---------------------------------------------------------------------
  report(ledger.total.length === 4, "the range keeps the gap month", `${ledger.total.length} months`);
  report(kpis.incomeMinor === 40_000_00, "income excludes transfers and adjustments", String(kpis.incomeMinor));
  report(kpis.spentMinor === 8_000_00 + 250_00 + 8_000_00 + 900_00 + 450_00 + 99_00, "spent is expense rows only", String(kpis.spentMinor));
  report(
    rows.reduce((sum, r) => sum + r.income, 0) === kpis.incomeMinor &&
      rows.reduce((sum, r) => sum + r.spent, 0) === kpis.spentMinor,
    "the KPIs equal the sum of the Months rows",
  );
  report(
    summarise(ledger.total[3]).remaining === kpis.balanceMinor,
    "the last balance point is the current balance",
    String(kpis.balanceMinor),
  );
  const accountSum = Object.values(ledger.byAccount).reduce((sum, months) => sum + months[months.length - 1].closing, 0);
  report(accountSum === kpis.balanceMinor, "the per-account balances add up to the total balance");

  // --- Categories -----------------------------------------------------------------
  const sums = await getCategoryMonthSumsForUser(db, userId, range);
  const categories = await getCategoryInfosForUser(db, userId);
  const spend = buildCategoryBreakdown(sums, categories, "expense");
  const income = buildCategoryBreakdown(sums, categories, "income");
  report(spend.totalMinor === kpis.spentMinor, "category totals add up to total spent", String(spend.totalMinor));
  report(spend.rows.reduce((sum, r) => sum + r.totalMinor, 0) === kpis.spentMinor, "the breakdown rows add up too");
  report(income.totalMinor === kpis.incomeMinor, "income categories add up to total income");
  report(spend.rows[0].name === "Rent" && spend.rows[1].name === "Food", "categories are ranked by amount", spend.rows.map((r) => r.name).join(", "));
  report(!sums.some((s) => (s.kind as string) === "transfer" || (s.kind as string) === "adjustment"), "no transfer or adjustment reaches the category sums");

  // --- Top spends and adjustments ---------------------------------------------------
  const top = await getTopExpensesForUser(
    db,
    userId,
    { from: monthBounds(FROM).from, to: monthBounds(CURRENT).to },
    3,
  );
  report(top.length === 3 && top.every((r) => r.kind === "expense"), "top spends are expenses only");
  report(
    top[0].amountMinor === 8_000_00 && top[1].amountMinor === 8_000_00 && top[2].amountMinor === 900_00,
    "top spends are the biggest first, a 9,000 transfer left out",
  );
  const adjustments = await getAdjustmentsForUser(db, userId, range);
  report(adjustments.length === 1 && adjustments[0].amountMinor === -120_00, "the range's adjustment is listed with its sign");

  // --- Account filter ----------------------------------------------------------------
  const cashOnly = await getCategoryMonthSumsForUser(db, userId, { ...range, accountIds: [cash.id] });
  const cashSpend = buildCategoryBreakdown(cashOnly, categories, "expense").totalMinor;
  const cashLedger = await getLedgerForUser(db, userId, { ...range, accountIds: [cash.id], currentMonth: CURRENT });
  report(cashSpend === 250_00 + 900_00 && buildKpis(cashLedger.total).spentMinor === cashSpend, "an account filter narrows categories and KPIs together");
  report(
    (await getAdjustmentsForUser(db, userId, { ...range, accountIds: [bank.id] })).length === 0,
    "an account filter narrows the adjustments",
  );
  report(
    (await getTopExpensesForUser(db, userId, { from: "2026-09-01", to: "2026-12-31", accountIds: [] }, 5)).length === 0,
    "an empty account list matches nothing",
  );

  // --- Ownership ---------------------------------------------------------------------
  const stranger = `finance-reports-nobody-${createId()}`;
  report((await getCategoryMonthSumsForUser(db, stranger, range)).length === 0, "another user sees none of these category sums");
  report((await getTopExpensesForUser(db, stranger, { from: "2026-09-01", to: "2026-12-31" }, 5)).length === 0, "another user sees none of these top spends");
  report((await getAdjustmentsForUser(db, stranger, range)).length === 0, "another user sees none of these adjustments");
}

async function main() {
  const userId = `finance-reports-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance reports check", email: `${userId}@example.invalid` });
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
