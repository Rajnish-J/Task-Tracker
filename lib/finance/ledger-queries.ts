// SQL for the ledger (spec 3 FT-LEDGER-02). Every function takes the user id
// explicitly and filters by it, so the same code serves the cache()d loaders
// in lib/finance/data.ts (user from the session), mutations inside a
// transaction (reconcile) and the dev check script. No next/* or react
// imports here.
//
// Money comes back from SUM(bigint) as a numeric string; toMinor() is the one
// place it becomes a number.

import { type AnyColumn, type SQL, sql } from "drizzle-orm";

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

// The signed effect of a row on its from-side account, in SQL. Mirrors
// effect() in lib/finance/ledger.ts.
const fromSideEffect = sql`case ${t.kind}
  when 'income' then ${t.amountMinor}
  when 'expense' then -${t.amountMinor}
  when 'transfer' then -${t.amountMinor}
  else ${t.amountMinor} end`;

type AggregateRow = {
  accountId: string;
  month: string;
  income: string | null;
  expense: string | null;
  transfersIn: string | null;
  transfersOut: string | null;
  adjustments: string | null;
};

// Per account and calendar month: income, expense, transfers in and out, and
// adjustments, for months in [from, to]. One grouped query over the from-side
// (accountId) UNION ALL the to-side (toAccountId of transfers), so each
// branch can use its (userId, account, occurredOn) index.
export function monthlyAggregatesQuery(userId: string, { from, to, accountIds }: LedgerRange): SQL {
  const start = monthBounds(from).from;
  const end = monthBounds(to).to;
  return sql`
    select "accountId", "month",
      sum("income") as "income",
      sum("expense") as "expense",
      sum("transfersIn") as "transfersIn",
      sum("transfersOut") as "transfersOut",
      sum("adjustments") as "adjustments"
    from (
      select ${t.accountId} as "accountId",
        to_char(date_trunc('month', ${t.occurredOn}), 'YYYY-MM') as "month",
        sum(case when ${t.kind} = 'income' then ${t.amountMinor} else 0 end) as "income",
        sum(case when ${t.kind} = 'expense' then ${t.amountMinor} else 0 end) as "expense",
        0::bigint as "transfersIn",
        sum(case when ${t.kind} = 'transfer' then ${t.amountMinor} else 0 end) as "transfersOut",
        sum(case when ${t.kind} = 'adjustment' then ${t.amountMinor} else 0 end) as "adjustments"
      from ${t}
      where ${t.userId} = ${userId}
        and ${t.occurredOn} >= ${start} and ${t.occurredOn} <= ${end}
        ${accountFilter(t.accountId, accountIds)}
      group by 1, 2
      union all
      select ${t.toAccountId} as "accountId",
        to_char(date_trunc('month', ${t.occurredOn}), 'YYYY-MM') as "month",
        0, 0, sum(${t.amountMinor}), 0, 0
      from ${t}
      where ${t.userId} = ${userId}
        and ${t.toAccountId} is not null and ${t.kind} = 'transfer'
        and ${t.occurredOn} >= ${start} and ${t.occurredOn} <= ${end}
        ${accountFilter(t.toAccountId, accountIds)}
      group by 1, 2
    ) as sides
    group by 1, 2
  `;
}

export async function getMonthlyAggregates(
  executor: LedgerExecutor,
  userId: string,
  range: LedgerRange,
): Promise<MonthAggregate[]> {
  const result = await executor.execute<AggregateRow>(monthlyAggregatesQuery(userId, range));
  return result.rows.map((row) => ({
    accountId: row.accountId,
    month: row.month as MonthKey,
    income: toMinor(row.income),
    expense: toMinor(row.expense),
    transfersIn: toMinor(row.transfersIn),
    transfersOut: toMinor(row.transfersOut),
    adjustments: toMinor(row.adjustments),
  }));
}

export type EffectsCutoff =
  // Rows dated strictly before this day.
  | { before: string }
  // Rows dated on or before this day.
  | { through: string };

// Per account: Σ effect of every transaction on the cut-off's side. Opening
// balances are not included. An account with no rows is absent.
export function effectsBeforeQuery(
  userId: string,
  cutoff: EffectsCutoff,
  accountIds?: readonly string[],
): SQL {
  const dateCondition =
    "before" in cutoff ? sql`${t.occurredOn} < ${cutoff.before}` : sql`${t.occurredOn} <= ${cutoff.through}`;
  return sql`
    select "accountId", sum("effect") as "total"
    from (
      select ${t.accountId} as "accountId", sum(${fromSideEffect}) as "effect"
      from ${t}
      where ${t.userId} = ${userId} and ${dateCondition}
        ${accountFilter(t.accountId, accountIds)}
      group by 1
      union all
      select ${t.toAccountId} as "accountId", sum(${t.amountMinor}) as "effect"
      from ${t}
      where ${t.userId} = ${userId}
        and ${t.toAccountId} is not null and ${t.kind} = 'transfer' and ${dateCondition}
        ${accountFilter(t.toAccountId, accountIds)}
      group by 1
    ) as sides
    group by 1
  `;
}

export async function getEffectsBefore(
  executor: LedgerExecutor,
  userId: string,
  cutoff: EffectsCutoff,
  accountIds?: readonly string[],
): Promise<Record<string, number>> {
  const result = await executor.execute<{ accountId: string; total: string | null }>(
    effectsBeforeQuery(userId, cutoff, accountIds),
  );
  const balances: Record<string, number> = {};
  for (const row of result.rows) balances[row.accountId] = toMinor(row.total);
  return balances;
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
    select ${a.id} as "id", ${a.name} as "name",
      ${a.openingBalanceMinor} as "openingBalanceMinor",
      to_char(${a.openingDate}, 'YYYY-MM-DD') as "openingDate",
      ${a.archivedAt} as "archivedAt",
      to_char(least(
        (select min(${t.occurredOn}) from ${t} where ${t.userId} = ${userId} and ${t.accountId} = ${a.id}),
        (select min(${t.occurredOn}) from ${t} where ${t.userId} = ${userId} and ${t.toAccountId} = ${a.id})
      ), 'YYYY-MM-DD') as "firstActivityOn"
    from ${a}
    where ${a.userId} = ${userId}
      ${accountFilter(a.id, accountIds)}
    order by ${a.sortOrder}, ${a.name}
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
    openingBalanceMinor: string | number;
    openingDate: string | null;
    archivedAt: unknown;
    firstActivityOn: string | null;
  }>(ledgerAccountsQuery(userId, accountIds));
  return result.rows.map((row) => {
    const openingSource = row.openingDate ?? row.firstActivityOn;
    return {
      accountId: row.id,
      name: row.name,
      openingBalanceMinor: toMinor(row.openingBalanceMinor),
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
