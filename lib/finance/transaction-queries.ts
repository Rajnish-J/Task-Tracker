// SQL for transaction lists. User-scoped and explicit about the user id, like
// ledger-queries. Spec 5's Transactions page adds its filtered list here.

import { and, between, desc, eq, gte, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { financeAccounts, financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import type { TransactionKind } from "@/lib/finance/constants";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { toMinor } from "@/lib/finance/money";
import { userCipher } from "@/lib/security/cipher";
import type { FieldCipher } from "@/lib/security/cipher";
import { monthBounds, type MonthKey } from "@/lib/finance/month";
import { occurredTimeOf } from "@/lib/finance/transaction-time";
import type { RecentCombo } from "@/lib/finance/transaction-form";
import {
  encodeCursor,
  TRANSACTIONS_PAGE_SIZE,
  type TransactionCursor,
  type TransactionFilters,
} from "@/lib/finance/transaction-filters";

const t = financeTransactions;
const txnAmount = (cipher: FieldCipher, enc: string | null, plain: string | number | bigint | null) =>
  toMinor(cipher.openNumber("FinanceTransaction", "amountMinor", enc, plain));
const openDescription = (cipher: FieldCipher, enc: string | null, plain: string | null) =>
  cipher.openText("FinanceTransaction", "description", enc, plain);
const openAccountName = (cipher: FieldCipher, enc: string | null, plain: string) =>
  cipher.openText("FinanceAccount", "name", enc, plain) ?? plain;
const toAccount = alias(financeAccounts, "toAccount");
const subcategory = alias(financeCategories, "subcategory");

export type TransactionListItem = {
  id: string;
  kind: TransactionKind;
  // Signed for adjustments, > 0 otherwise.
  amountMinor: number;
  occurredOn: string;
  description: string | null;
  accountName: string;
  toAccountName: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
};

// The month's latest transactions: newest day first, then by time of day
// when known, then by when they were entered.
export async function getRecentTransactionsForUser(
  executor: LedgerExecutor,
  userId: string,
  month: MonthKey,
  limit: number,
): Promise<TransactionListItem[]> {
  const { from, to } = monthBounds(month);
  const rows = await executor
    .select({
      id: t.id,
      kind: t.kind,
      amountMinor: t.amountMinor,
      amountMinorEnc: t.amountMinorEnc,
      occurredOn: t.occurredOn,
      description: t.description,
      descriptionEnc: t.descriptionEnc,
      accountName: financeAccounts.name,
      accountNameEnc: financeAccounts.nameEnc,
      toAccountName: toAccount.name,
      toAccountNameEnc: toAccount.nameEnc,
      categoryName: financeCategories.name,
      categoryIcon: financeCategories.icon,
    })
    .from(t)
    .innerJoin(financeAccounts, eq(financeAccounts.id, t.accountId))
    .leftJoin(toAccount, eq(toAccount.id, t.toAccountId))
    .leftJoin(financeCategories, eq(financeCategories.id, t.categoryId))
    .where(and(eq(t.userId, userId), between(t.occurredOn, from, to)))
    .orderBy(desc(t.occurredOn), sql`${t.occurredAt} desc nulls last`, desc(t.createdAt), desc(t.id))
    .limit(limit);
  const cipher = await userCipher(userId);
  return rows.map(({ amountMinorEnc, descriptionEnc, accountNameEnc, toAccountNameEnc, ...row }) => ({
    ...row,
    kind: row.kind as TransactionKind,
    amountMinor: txnAmount(cipher, amountMinorEnc, row.amountMinor),
    description: openDescription(cipher, descriptionEnc, row.description),
    accountName: openAccountName(cipher, accountNameEnc, row.accountName),
    toAccountName: row.toAccountName === null ? null : openAccountName(cipher, toAccountNameEnc, row.toAccountName),
  }));
}

// How many income / expense rows each category (and subcategory, counted
// towards itself) got since `since`, for ordering the add dialog's chips.
export async function getCategoryUsageForUser(
  executor: LedgerExecutor,
  userId: string,
  since: string,
): Promise<Record<string, number>> {
  const rows = await executor
    .select({ categoryId: t.categoryId, count: sql<number>`count(*)::int` })
    .from(t)
    .where(and(eq(t.userId, userId), gte(t.occurredOn, since), isNotNull(t.categoryId)))
    .groupBy(t.categoryId);
  const usage: Record<string, number> = {};
  for (const row of rows) if (row.categoryId) usage[row.categoryId] = row.count;
  return usage;
}

// The user's latest distinct (category, description) pairs, newest first, for
// the description autocomplete.
export async function getRecentDescriptionsForUser(
  executor: LedgerExecutor,
  userId: string,
  limit: number,
): Promise<{ categoryId: string | null; description: string }[]> {
  const [rows, cipher] = await Promise.all([
    executor
      .select({
        categoryId: t.categoryId,
        description: t.description,
        descriptionEnc: t.descriptionEnc,
        occurredOn: t.occurredOn,
      })
      .from(t)
      .where(and(eq(t.userId, userId), or(isNotNull(t.description), isNotNull(t.descriptionEnc))))
      .orderBy(desc(t.occurredOn)),
    userCipher(userId),
  ]);
  // Distinct (category, description), newest first. Descriptions are encrypted,
  // so the grouping happens here rather than in SQL (AND-SEC-04).
  const seen = new Set<string>();
  const out: { categoryId: string | null; description: string }[] = [];
  for (const row of rows) {
    const description = openDescription(cipher, row.descriptionEnc, row.description);
    if (!description) continue;
    const key = JSON.stringify([row.categoryId, description]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ categoryId: row.categoryId, description });
    if (out.length >= limit) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The Transactions page (spec 5 FT-TXN-04)
// ---------------------------------------------------------------------------

// One row of the page, with everything the table, the edit dialog and the
// row menu need.
export type TransactionRow = {
  id: string;
  kind: TransactionKind;
  // Signed for adjustments, > 0 otherwise.
  amountMinor: number;
  occurredOn: string;
  // "HH:mm", or null when no time was recorded.
  occurredTime: string | null;
  description: string | null;
  accountId: string;
  accountName: string;
  toAccountId: string | null;
  toAccountName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  imported: boolean;
  recurring: boolean;
};

export type TransactionPage = { rows: TransactionRow[]; nextCursor: string | null };

// The columns a TransactionRow is built from, and the mapping to it. Shared by
// the Transactions page and the Reports page's top spends.
const ROW_FIELDS = {
    id: t.id,
    kind: t.kind,
    amountMinor: t.amountMinor,
    amountMinorEnc: t.amountMinorEnc,
    occurredOn: t.occurredOn,
    occurredAt: t.occurredAt,
    description: t.description,
    descriptionEnc: t.descriptionEnc,
    accountId: t.accountId,
    accountName: financeAccounts.name,
    accountNameEnc: financeAccounts.nameEnc,
    toAccountId: t.toAccountId,
    toAccountName: toAccount.name,
    toAccountNameEnc: toAccount.nameEnc,
    categoryId: t.categoryId,
    categoryName: financeCategories.name,
    categoryIcon: financeCategories.icon,
    subcategoryId: t.subcategoryId,
    subcategoryName: subcategory.name,
    importBatchId: t.importBatchId,
    recurringRuleId: t.recurringRuleId,
    occurredAtText: sql<string | null>`${t.occurredAt}::text`,
    createdAtText: sql<string>`${t.createdAt}::text`,
};

type RawRow = {
  id: string;
  kind: string;
  amountMinor: string | number | bigint;
  amountMinorEnc: string | null;
  occurredOn: string;
  occurredAt: Date | null;
  description: string | null;
  descriptionEnc: string | null;
  accountId: string;
  accountName: string;
  accountNameEnc: string | null;
  toAccountId: string | null;
  toAccountName: string | null;
  toAccountNameEnc: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  subcategoryId: string | null;
  subcategoryName: string | null;
  importBatchId: string | null;
  recurringRuleId: string | null;
};

function toTransactionRow(row: RawRow, cipher: FieldCipher): TransactionRow {
  return {
    id: row.id,
    kind: row.kind as TransactionKind,
    amountMinor: txnAmount(cipher, row.amountMinorEnc, row.amountMinor),
    occurredOn: row.occurredOn,
    occurredTime: occurredTimeOf(row.occurredAt),
    description: openDescription(cipher, row.descriptionEnc, row.description),
    accountId: row.accountId,
    accountName: openAccountName(cipher, row.accountNameEnc, row.accountName),
    toAccountId: row.toAccountId,
    toAccountName: row.toAccountName === null ? null : openAccountName(cipher, row.toAccountNameEnc, row.toAccountName),
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    categoryIcon: row.categoryIcon,
    subcategoryId: row.subcategoryId,
    subcategoryName: row.subcategoryName,
    imported: row.importBatchId !== null,
    recurring: row.recurringRuleId !== null,
  };
}

// The biggest expenses in [from, to] (transfers and adjustments are not
// spending), largest first. `accountIds` narrows to those accounts.
export async function getTopExpensesForUser(
  executor: LedgerExecutor,
  userId: string,
  range: { from: string; to: string; accountIds?: readonly string[] },
  limit: number,
): Promise<TransactionRow[]> {
  const conditions: (SQL | undefined)[] = [
    eq(t.userId, userId),
    eq(t.kind, "expense"),
    between(t.occurredOn, range.from, range.to),
  ];
  if (range.accountIds) {
    conditions.push(range.accountIds.length > 0 ? inArray(t.accountId, [...range.accountIds]) : sql`false`);
  }
  const [rows, cipher] = await Promise.all([
    executor
      .select(ROW_FIELDS)
      .from(t)
      .innerJoin(financeAccounts, eq(financeAccounts.id, t.accountId))
      .leftJoin(toAccount, eq(toAccount.id, t.toAccountId))
      .leftJoin(financeCategories, eq(financeCategories.id, t.categoryId))
      .leftJoin(subcategory, eq(subcategory.id, t.subcategoryId))
      .where(and(...conditions)),
    userCipher(userId),
  ]);
  // Amounts are encrypted, so "largest first" is decided here (AND-SEC-03).
  return rows
    .map((row) => toTransactionRow(row, cipher))
    .sort((x, y) => y.amountMinor - x.amountMinor || (x.occurredOn < y.occurredOn ? 1 : x.occurredOn > y.occurredOn ? -1 : 0) || (x.id < y.id ? 1 : -1))
    .slice(0, limit);
}

// The filters as a WHERE clause, scoped to the user. Account filters match
// either side of a transfer; a category filter matches the category or the
// subcategory; search is a parameterised, case-insensitive ILIKE with `%`,
// `_` and `\` in the query escaped.
function filterWhere(userId: string, filters: TransactionFilters): SQL {
  const conditions: (SQL | undefined)[] = [eq(t.userId, userId), between(t.occurredOn, filters.from, filters.to)];
  if (filters.kinds.length > 0) conditions.push(inArray(t.kind, filters.kinds));
  if (filters.accountIds.length > 0) {
    conditions.push(or(inArray(t.accountId, filters.accountIds), inArray(t.toAccountId, filters.accountIds)));
  }
  if (filters.categoryIds.length > 0) {
    conditions.push(or(inArray(t.categoryId, filters.categoryIds), inArray(t.subcategoryId, filters.categoryIds)));
  }
  // `q` is not applied here: descriptions are encrypted, so the search runs on
  // the decrypted rows in the app (AND-SEC-04, see matchesSearch).
  return and(...conditions) as SQL;
}

// Rows after `cursor` in (occurredOn desc, occurredAt desc nulls last,
// createdAt desc, id desc) order. Compared in SQL on the text the database
// printed, so timestamp precision survives the round trip.
function afterCursor(cursor: TransactionCursor): SQL {
  const sameDay = sql`${t.occurredOn} = ${cursor.on}`;
  const tie = sql`(${t.createdAt} < ${cursor.created}::timestamp or (${t.createdAt} = ${cursor.created}::timestamp and ${t.id} < ${cursor.id}))`;
  const timeOrder =
    cursor.at === null
      ? sql`(${t.occurredAt} is null and ${tie})`
      : sql`(${t.occurredAt} < ${cursor.at}::timestamptz or ${t.occurredAt} is null or (${t.occurredAt} = ${cursor.at}::timestamptz and ${tie}))`;
  return sql`(${t.occurredOn} < ${cursor.on} or (${sameDay} and ${timeOrder}))`;
}

// One page (100 rows) of the user's transactions matching `filters`, newest
// first, plus the cursor for the next page (null on the last one).
export async function getTransactionsForUser(
  executor: LedgerExecutor,
  userId: string,
  filters: TransactionFilters,
  cursor?: TransactionCursor | null,
  pageSize = TRANSACTIONS_PAGE_SIZE,
): Promise<TransactionPage> {
  const cipher = await userCipher(userId);
  if (filters.q) return searchTransactions(executor, userId, filters, cursor, pageSize, cipher);
  const where = cursor ? and(filterWhere(userId, filters), afterCursor(cursor)) : filterWhere(userId, filters);
  const rows = await executor
    .select(ROW_FIELDS)
    .from(t)
    .innerJoin(financeAccounts, eq(financeAccounts.id, t.accountId))
    .leftJoin(toAccount, eq(toAccount.id, t.toAccountId))
    .leftJoin(financeCategories, eq(financeCategories.id, t.categoryId))
    .leftJoin(subcategory, eq(subcategory.id, t.subcategoryId))
    .where(where)
    .orderBy(desc(t.occurredOn), sql`${t.occurredAt} desc nulls last`, desc(t.createdAt), desc(t.id))
    .limit(pageSize + 1);

  const hasMore = rows.length > pageSize;
  const page = hasMore ? rows.slice(0, pageSize) : rows;
  const last = page[page.length - 1];
  return {
    rows: page.map((row) => toTransactionRow(row, cipher)),
    nextCursor:
      hasMore && last
        ? encodeCursor({ on: last.occurredOn, at: last.occurredAtText, created: last.createdAtText, id: last.id })
        : null,
  };
}

// Case-insensitive substring match on the description, like the ILIKE it
// replaces.
function matchesSearch(description: string | null, q: string): boolean {
  return description !== null && description.toLowerCase().includes(q.toLowerCase());
}

// The search path: every row matching the other filters is loaded, decrypted
// and filtered here, then paged in the same order and with the same cursor.
async function searchTransactions(
  executor: LedgerExecutor,
  userId: string,
  filters: TransactionFilters,
  cursor: TransactionCursor | null | undefined,
  pageSize: number,
  cipher: FieldCipher,
): Promise<TransactionPage> {
  const all = await executor
    .select(ROW_FIELDS)
    .from(t)
    .innerJoin(financeAccounts, eq(financeAccounts.id, t.accountId))
    .leftJoin(toAccount, eq(toAccount.id, t.toAccountId))
    .leftJoin(financeCategories, eq(financeCategories.id, t.categoryId))
    .leftJoin(subcategory, eq(subcategory.id, t.subcategoryId))
    .where(filterWhere(userId, filters))
    .orderBy(desc(t.occurredOn), sql`${t.occurredAt} desc nulls last`, desc(t.createdAt), desc(t.id));
  const matching = all.filter((row) => matchesSearch(openDescription(cipher, row.descriptionEnc, row.description), filters.q));
  let start = 0;
  if (cursor) {
    const at = matching.findIndex((row) => row.id === cursor.id);
    start = at >= 0 ? at + 1 : matching.findIndex((row) => row.occurredOn < cursor.on);
    if (start < 0) start = matching.length;
  }
  const slice = matching.slice(start, start + pageSize + 1);
  const hasMore = slice.length > pageSize;
  const page = hasMore ? slice.slice(0, pageSize) : slice;
  const last = page[page.length - 1];
  return {
    rows: page.map((row) => toTransactionRow(row, cipher)),
    nextCursor:
      hasMore && last
        ? encodeCursor({ on: last.occurredOn, at: last.occurredAtText, created: last.createdAtText, id: last.id })
        : null,
  };
}

export type TransactionTotals = { count: number; incomeMinor: number; spentMinor: number };

// Count, income and spent over every row matching `filters` (not just the
// loaded page), for "Filtered: ₹X spent / ₹Y income".
export async function getTransactionTotalsForUser(
  executor: LedgerExecutor,
  userId: string,
  filters: TransactionFilters,
): Promise<TransactionTotals> {
  const [all, cipher] = await Promise.all([
    executor
      .select({
        kind: t.kind,
        amountMinor: t.amountMinor,
        amountMinorEnc: t.amountMinorEnc,
        description: t.description,
        descriptionEnc: t.descriptionEnc,
      })
      .from(t)
      .where(filterWhere(userId, filters)),
    userCipher(userId),
  ]);
  const rows = filters.q
    ? all.filter((row) => matchesSearch(openDescription(cipher, row.descriptionEnc, row.description), filters.q))
    : all;
  // Summed here: the amounts are encrypted (AND-SEC-03).
  let incomeMinor = 0;
  let spentMinor = 0;
  for (const row of rows) {
    if (row.kind === "income") incomeMinor += txnAmount(cipher, row.amountMinorEnc, row.amountMinor);
    else if (row.kind === "expense") spentMinor += txnAmount(cipher, row.amountMinorEnc, row.amountMinor);
  }
  return { count: rows.length, incomeMinor, spentMinor };
}

// The most frequent description + category + amount combinations of income
// and expense rows since `since` (transfers and adjustments are left out),
// with the account the latest one used. Backs the add dialog's "Recent" chips.
export async function getRecentCombosForUser(
  executor: LedgerExecutor,
  userId: string,
  since: string,
  limit: number,
): Promise<RecentCombo[]> {
  const [rows, cipher] = await Promise.all([
    executor
      .select({
        kind: t.kind,
        amountMinor: t.amountMinor,
        amountMinorEnc: t.amountMinorEnc,
        categoryId: t.categoryId,
        subcategoryId: t.subcategoryId,
        description: t.description,
        descriptionEnc: t.descriptionEnc,
        accountId: t.accountId,
        occurredOn: t.occurredOn,
        createdAt: t.createdAt,
      })
      .from(t)
      .where(
        and(
          eq(t.userId, userId),
          gte(t.occurredOn, since),
          inArray(t.kind, ["income", "expense"]),
          isNotNull(t.categoryId),
        ),
      ),
    userCipher(userId),
  ]);

  // Grouped here: the amount is encrypted (AND-SEC-03). A group is the same
  // kind, amount, category, subcategory and description; its account is the
  // one the latest row used.
  type Group = { combo: RecentCombo; lastOn: string; latestKey: string };
  const groups = new Map<string, Group>();
  for (const row of rows) {
    if (!row.categoryId) continue;
    const amountMinor = txnAmount(cipher, row.amountMinorEnc, row.amountMinor);
    const description = openDescription(cipher, row.descriptionEnc, row.description);
    const key = JSON.stringify([row.kind, amountMinor, row.categoryId, row.subcategoryId, description]);
    const order = `${row.occurredOn}|${row.createdAt.toISOString()}`;
    const group = groups.get(key);
    if (!group) {
      groups.set(key, {
        combo: {
          kind: row.kind as "income" | "expense",
          amountMinor,
          categoryId: row.categoryId,
          subcategoryId: row.subcategoryId,
          description: description && description !== "" ? description : null,
          accountId: row.accountId,
          count: 1,
        },
        lastOn: row.occurredOn,
        latestKey: order,
      });
      continue;
    }
    group.combo.count += 1;
    if (row.occurredOn > group.lastOn) group.lastOn = row.occurredOn;
    if (order > group.latestKey) {
      group.latestKey = order;
      group.combo.accountId = row.accountId;
    }
  }
  return [...groups.values()]
    .sort((x, y) => y.combo.count - x.combo.count || (x.lastOn < y.lastOn ? 1 : x.lastOn > y.lastOn ? -1 : 0))
    .slice(0, limit)
    .map((g) => g.combo);
}
