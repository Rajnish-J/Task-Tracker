// SQL for the ledger (spec 3 FT-LEDGER-02). Every function takes the user id
// explicitly and filters by it, so the same code serves the cache()d loaders
// in lib/finance/data.ts (user from the session), mutations inside a
// transaction (reconcile) and the dev check script. No next/* or react
// imports here.
//
// Money is decrypted per row (AND-SEC-03); toMinor() is the one place it
// becomes a number.

import { type AnyColumn, type SQL, and, eq, gte, inArray, lt, lte, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeTransactions } from "@/lib/db/finance-schema";
import {
  buildMonthlyLedger,
  ledgerStart,
  type AccountOpening,
  type Ledger,
  type MonthAggregate,
} from "@/lib/finance/ledger";
import { monthBounds, type MonthKey } from "@/lib/finance/month";
import { sumMinor, toMinor } from "@/lib/finance/money";
import { byAccountOrder } from "@/lib/finance/sealing";
import { userCipher } from "@/lib/security/cipher";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type LedgerExecutor = typeof db | Tx;

export type LedgerRange = {
  from: MonthKey;
  to: MonthKey;
  // Only these accounts. Omitted = every account, archived ones included.
  accountIds?: readonly string[];
  // The user's current month: later months are dropped (see BuildLedgerInput).
  currentMonth?: MonthKey;
};

const t = financeTransactions;

// `and <column> in (…)`, or nothing when every account is wanted.
function accountFilter(column: AnyColumn, accountIds: readonly string[] | undefined): SQL {
  if (!accountIds) return sql``;
  if (accountIds.length === 0) return sql` and false`;
  return sql` and ${column} in (${sql.join(
    accountIds.map((id) => sql`${id}`),
    sql`, `,
  )})`;
}

// Amounts are encrypted (AND-SEC-03), so totals are computed here from the
// decrypted rows instead of by SUM() in SQL. Rows are fetched narrowly (ids,
// kind, date, amount) and fed to the same pure builders as before.
type AmountRow = {
  accountId: string;
  toAccountId: string | null;
  kind: string;
  occurredOn: string;
  amountMinor: number;
};

async function fetchAmountRows(
  executor: LedgerExecutor,
  userId: string,
  conditions: (SQL | undefined)[],
  accountIds: readonly string[] | undefined,
): Promise<AmountRow[]> {
  const where = [eq(t.userId, userId), ...conditions];
  if (accountIds) {
    if (accountIds.length === 0) return [];
    const ids = [...accountIds];
    where.push(or(inArray(t.accountId, ids), inArray(t.toAccountId, ids)));
  }
  const [rows, cipher] = await Promise.all([
    executor
      .select({
        accountId: t.accountId,
        toAccountId: t.toAccountId,
        kind: t.kind,
        occurredOn: t.occurredOn,
        amountMinor: t.amountMinor,
        amountMinorEnc: t.amountMinorEnc,
      })
      .from(t)
      .where(and(...where)),
    userCipher(userId),
  ]);
  return rows.map((row) => ({
    accountId: row.accountId,
    toAccountId: row.toAccountId,
    kind: row.kind,
    occurredOn: row.occurredOn,
    amountMinor: toMinor(cipher.openNumber("FinanceTransaction", "amountMinor", row.amountMinorEnc, row.amountMinor)),
  }));
}

// Per account and calendar month: income, expense, transfers in and out, and
// adjustments, for months in [from, to]. The from-side (accountId) and the
// to-side (toAccountId of transfers) are both counted, like the old UNION ALL.
export function aggregateByMonth(rows: readonly AmountRow[], accountIds?: readonly string[]): MonthAggregate[] {
  const wanted = accountIds ? new Set(accountIds) : null;
  const byKey = new Map<string, MonthAggregate>();
  const entry = (accountId: string, month: string) => {
    const key = `${accountId}|${month}`;
    let value = byKey.get(key);
    if (!value) {
      value = { accountId, month: month as MonthKey, income: 0, expense: 0, transfersIn: 0, transfersOut: 0, adjustments: 0 };
      byKey.set(key, value);
    }
    return value;
  };
  for (const row of rows) {
    const month = row.occurredOn.slice(0, 7);
    if (!wanted || wanted.has(row.accountId)) {
      const e = entry(row.accountId, month);
      if (row.kind === "income") e.income += row.amountMinor;
      else if (row.kind === "expense") e.expense += row.amountMinor;
      else if (row.kind === "transfer") e.transfersOut += row.amountMinor;
      else if (row.kind === "adjustment") e.adjustments += row.amountMinor;
    }
    if (row.kind === "transfer" && row.toAccountId && (!wanted || wanted.has(row.toAccountId))) {
      entry(row.toAccountId, month).transfersIn += row.amountMinor;
    }
  }
  return [...byKey.values()];
}

export async function getMonthlyAggregates(
  executor: LedgerExecutor,
  userId: string,
  { from, to, accountIds }: LedgerRange,
): Promise<MonthAggregate[]> {
  const rows = await fetchAmountRows(
    executor,
    userId,
    [gte(t.occurredOn, monthBounds(from).from), lte(t.occurredOn, monthBounds(to).to)],
    accountIds,
  );
  return aggregateByMonth(rows, accountIds);
}

export type EffectsCutoff =
  // Rows dated strictly before this day.
  | { before: string }
  // Rows dated on or before this day.
  | { through: string };

// Signed effect of a row on its from-side account. Mirrors effect() in
// lib/finance/ledger.ts.
const fromSideEffect = (kind: string, amount: number) => (kind === "income" || kind === "adjustment" ? amount : -amount);

// Per account: Σ effect of every transaction on the cut-off's side. Opening
// balances are not included. An account with no rows is absent.
export function sumEffects(rows: readonly AmountRow[], accountIds?: readonly string[]): Record<string, number> {
  const wanted = accountIds ? new Set(accountIds) : null;
  const totals: Record<string, number> = {};
  for (const row of rows) {
    if (!wanted || wanted.has(row.accountId)) {
      totals[row.accountId] = (totals[row.accountId] ?? 0) + fromSideEffect(row.kind, row.amountMinor);
    }
    if (row.kind === "transfer" && row.toAccountId && (!wanted || wanted.has(row.toAccountId))) {
      totals[row.toAccountId] = (totals[row.toAccountId] ?? 0) + row.amountMinor;
    }
  }
  return totals;
}

export async function getEffectsBefore(
  executor: LedgerExecutor,
  userId: string,
  cutoff: EffectsCutoff,
  accountIds?: readonly string[],
): Promise<Record<string, number>> {
  const dateCondition = "before" in cutoff ? lt(t.occurredOn, cutoff.before) : lte(t.occurredOn, cutoff.through);
  return sumEffects(await fetchAmountRows(executor, userId, [dateCondition], accountIds), accountIds);
}

// Per account: Σ effect of everything before `month` — the opening of the
// first month in a range, before opening balances.
export function getBalancesBefore(
  executor: LedgerExecutor,
  userId: string,
  month: MonthKey,
  accountIds?: readonly string[],
): Promise<Record<string, number>> {
  return getEffectsBefore(executor, userId, { before: monthBounds(month).from }, accountIds);
}

// The start of the user's history (see ledgerStart): the earliest opening or
// first-transaction month over every account. Null with no accounts/activity.
export function historyStartOf(accounts: readonly LedgerAccount[]): MonthKey | null {
  return ledgerStart(
    accounts.flatMap((account) => [
      account.openingMonth,
      account.firstActivityOn ? (account.firstActivityOn.slice(0, 7) as MonthKey) : null,
    ]),
  );
}

export type LedgerAccount = AccountOpening & {
  name: string;
  archived: boolean;
  // The account's earliest transaction (either side), or null.
  firstActivityOn: string | null;
  openingDate: string | null;
};

const a = financeAccounts;

// Every account of the user with what the ledger needs. A missing
// openingDate resolves to the month of the account's first transaction, so
// the opening balance never shows up before the account was in use.
export function ledgerAccountsQuery(userId: string, accountIds?: readonly string[]): SQL {
  return sql`
    select ${a.id} as "id", ${a.name} as "name", ${a.nameEnc} as "nameEnc", ${a.sortOrder} as "sortOrder",
      ${a.openingBalanceMinor} as "openingBalanceMinor",
      ${a.openingBalanceMinorEnc} as "openingBalanceMinorEnc",
      to_char(${a.openingDate}, 'YYYY-MM-DD') as "openingDate",
      ${a.archivedAt} as "archivedAt",
      to_char(least(
        (select min(${t.occurredOn}) from ${t} where ${t.userId} = ${userId} and ${t.accountId} = ${a.id}),
        (select min(${t.occurredOn}) from ${t} where ${t.userId} = ${userId} and ${t.toAccountId} = ${a.id})
      ), 'YYYY-MM-DD') as "firstActivityOn"
    from ${a}
    where ${a.userId} = ${userId}
      ${accountFilter(a.id, accountIds)}
  `;
}

export async function getLedgerAccounts(
  executor: LedgerExecutor,
  userId: string,
  accountIds?: readonly string[],
): Promise<LedgerAccount[]> {
  const result = await executor.execute<{
    id: string;
    name: string;
    nameEnc: string | null;
    sortOrder: number;
    openingBalanceMinor: string | number;
    openingBalanceMinorEnc: string | null;
    openingDate: string | null;
    archivedAt: unknown;
    firstActivityOn: string | null;
  }>(ledgerAccountsQuery(userId, accountIds));
  const cipher = await userCipher(userId);
  // Names are encrypted, so the order (sortOrder, then name) is applied here.
  const ordered = result.rows
    .map((row) => ({ ...row, name: cipher.openText("FinanceAccount", "name", row.nameEnc, row.name) ?? row.name }))
    .sort(byAccountOrder);
  return ordered.map((row) => {
    const openingSource = row.openingDate ?? row.firstActivityOn;
    return {
      accountId: row.id,
      name: row.name,
      openingBalanceMinor: toMinor(
        cipher.openNumber("FinanceAccount", "openingBalanceMinor", row.openingBalanceMinorEnc, row.openingBalanceMinor),
      ),
      openingMonth: openingSource ? (openingSource.slice(0, 7) as MonthKey) : null,
      openingDate: row.openingDate,
      archived: row.archivedAt !== null,
      firstActivityOn: row.firstActivityOn,
    };
  });
}

// The ledger for [from, to]: account openings + "everything before from" +
// the per-month sums, through the pure builder. The one function every page
// reads balances from.
export async function getLedgerForUser(
  executor: LedgerExecutor,
  userId: string,
  range: LedgerRange,
): Promise<Ledger> {
  const [accounts, balancesBefore, aggregates] = await Promise.all([
    getLedgerAccounts(executor, userId, range.accountIds),
    getBalancesBefore(executor, userId, range.from, range.accountIds),
    getMonthlyAggregates(executor, userId, range),
  ]);
  return buildMonthlyLedger({
    aggregates,
    openings: accounts,
    balancesBefore,
    from: range.from,
    to: range.to,
    currentMonth: range.currentMonth,
  });
}

// Each account's balance at the end of `asOf` (inclusive): its opening
// balance when it applies by then, plus every effect dated on or before it.
export async function getAccountBalancesForUser(
  executor: LedgerExecutor,
  userId: string,
  asOf: string,
  accountIds?: readonly string[],
): Promise<Record<string, number>> {
  const [accounts, effects] = await Promise.all([
    getLedgerAccounts(executor, userId, accountIds),
    getEffectsBefore(executor, userId, { through: asOf }, accountIds),
  ]);
  const asOfMonth = asOf.slice(0, 7);
  const balances: Record<string, number> = {};
  for (const account of accounts) {
    const opening =
      account.openingMonth === null || account.openingMonth <= asOfMonth ? account.openingBalanceMinor : 0;
    balances[account.accountId] = sumMinor([opening, effects[account.accountId] ?? 0]);
  }
  return balances;
}
