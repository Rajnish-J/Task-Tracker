import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import {
  bool,
  clearList,
  date,
  fail,
  given,
  keeper,
  num,
  ok,
  oneOf,
  str,
  text,
  tool,
  type Change,
  type ChatToolDef,
  type Input,
  type ToolContext,
  type ToolResult,
} from "@/lib/ai/tools/shared";
import { db } from "@/lib/db";
import { financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import { summariseBudgets } from "@/lib/finance/budgets";
import {
  createCategoryCore,
  deleteCategoryCore,
  describeUsage,
  getCategoryReferences,
  updateCategoryCore,
} from "@/lib/finance/category-mutations";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPE_VALUES,
  CATEGORY_KIND_VALUES,
  DEFAULT_ACCOUNT_TYPE,
  DEFAULT_RECURRING_MODE,
  RECURRING_KIND_VALUES,
  RECURRING_MODE_LABELS,
  RECURRING_MODE_VALUES,
  REPORT_RANGE_VALUES,
  TRANSACTION_KIND_VALUES,
  type AccountType,
  type RecurringMode,
} from "@/lib/finance/constants";
import {
  getAccountFirstActivityForUser,
  getFinanceAccountsForUser,
  getFinanceSettingsForUser,
  getMonthSummaryForUser,
  getReportDataForUser,
  loadAccountBalances,
  loadBudgetsView,
  loadDueRecurring,
  loadRecurringPage,
  loadTransactionsPage,
  loadTransactionTotals,
  type ReportData,
} from "@/lib/finance/data";
import { FinanceValidationError } from "@/lib/finance/errors";
import type { MonthSummary } from "@/lib/finance/ledger";
import { formatMoney, sumMinor } from "@/lib/finance/money";
import { addMonths, currentMonth, formatMonth, monthBounds, type MonthKey } from "@/lib/finance/month";
import {
  bulkUpdateTransactionsCore,
  clearBudgetCore,
  createAccountCore,
  createRuleCore,
  createTransactionCore,
  deleteAccountCore,
  deleteRuleCore,
  deleteTransactionsCore,
  pauseRuleCore,
  postOccurrenceCore,
  previewReconcileCore,
  reconcileAccountCore,
  resumeRuleCore,
  setBudgetsBulkCore,
  skipOccurrenceCore,
  updateAccountCore,
  updateRuleCore,
  updateTransactionCore,
} from "@/lib/finance/mutations";
import { getRecurringRule } from "@/lib/finance/recurring-queries";
import { scheduleLabel } from "@/lib/finance/recurring";
import { getCategoryInfosForUser, getCategoryMonthSumsForUser } from "@/lib/finance/report-queries";
import { buildCategoryBreakdown } from "@/lib/finance/reports";
import {
  assertCategoryDepth,
  assertCategoryMatchesKind,
  assertNotArchived,
  assertOpeningDateBeforeFirstTxn,
  assertOwnedAccounts,
  assertSubcategoryOf,
  assertTopLevelCategory,
} from "@/lib/finance/rules";
import {
  accountSchema,
  bulkBudgetsSchema,
  bulkUpdateTransactionsSchema,
  categorySchema,
  deleteTransactionsSchema,
  idSchema,
  isoDateSchema,
  moneySchema,
  monthSchema,
  reconcileSchema,
  recurringRuleSchema,
  ruleTargetSchema,
  toRuleInput,
  toTransactionInput,
  transactionSchema,
  updateAccountSchema,
  updateCategorySchema,
  updateRecurringRuleSchema,
  updateTransactionSchema,
} from "@/lib/finance/schemas";
import { openDescriptionOf, TXN } from "@/lib/finance/sealing";
import { normalizeFinanceName } from "@/lib/finance/text";
import { parseTransactionFilters } from "@/lib/finance/transaction-filters";
import { getTopExpensesForUser, type TransactionRow } from "@/lib/finance/transaction-queries";
import { latestTimeToday, occurredTimeOf } from "@/lib/finance/transaction-time";
import { formatIsoDate } from "@/lib/health/dates";
import { userCipher } from "@/lib/security/cipher";

// The assistant's finance tools (CHAT-TRACK-02). Each one runs the same schema
// and the same function as the app's own form, for the session's user. Money is
// rupees on the way in and formatted text on the way out, never paise.
//
// Every change waits for the user's button, so each is made in two parts: the
// checked input described in words, and `run`, which does exactly that.

const MAX_ADD = 10;
const MAX_LISTED = 30;
// Leaves room under the cap on a tool result, so the list is never cut mid-row.
const MAX_LIST_CHARS = 5_500;

const month = text("YYYY-MM");
const rupees = { ...num, description: "Rupees" };
const MONEY_KINDS = ["expense", "income", "transfer"] as const;

const transactionFields = {
  kind: oneOf(MONEY_KINDS),
  amount: rupees,
  date,
  time: text("HH:mm"),
  accountId: text("Default account if left out"),
  toAccountId: text("Transfers only"),
  categoryId: str,
  subcategoryId: str,
  description: str,
};

const DELETE_TYPES = ["transactions", "budget", "recurring_rule", "category", "account"] as const;
const RECURRING_ACTIONS = ["post", "skip", "pause", "resume"] as const;

export const FINANCE_TOOLS: ChatToolDef[] = [
  tool("get_finance_overview", "A month's income, spending, balance, budgets and what is due.", { month }),
  tool("find_transactions", "Search transactions, newest first, with totals of all matches. No dates means all time.", {
    text: text("Words in the description"),
    from: date,
    to: date,
    kind: oneOf(TRANSACTION_KIND_VALUES),
    accountId: str,
    categoryId: str,
  }),
  tool("get_spending_report", "Totals by category and the biggest spends, for one month or a range.", {
    month,
    range: oneOf(REPORT_RANGE_VALUES),
    accountId: str,
    kind: oneOf(CATEGORY_KIND_VALUES),
  }),
  tool("get_budgets", "Budget, spent and left per category.", { month }),
  tool("get_accounts", "Accounts with balances."),
  tool("get_recurring", "Recurring rules with ids, and what is due."),
  tool(
    "add_transactions",
    `Add up to ${MAX_ADD} expenses, incomes or transfers in one call.`,
    {
      transactions: {
        type: "array",
        items: {
          type: "object",
          properties: transactionFields,
          required: ["kind", "amount"],
          additionalProperties: false,
        },
      },
    },
    ["transactions"],
  ),
  tool(
    "update_transaction",
    "Change one transaction. Send only what changes.",
    { transactionId: str, ...transactionFields, accountId: str, clear: clearList(["description", "time", "subcategoryId"]) },
    ["transactionId"],
  ),
  tool(
    "recategorize_transactions",
    "Move many transactions to a category or account.",
    { transactionIds: { type: "array", items: str }, categoryId: str, subcategoryId: str, accountId: str },
    ["transactionIds"],
  ),
  tool(
    "set_budgets",
    "Set monthly budgets on top-level expense categories: for one month, or every month if month is left out.",
    {
      month,
      items: {
        type: "array",
        items: {
          type: "object",
          properties: { categoryId: str, amount: rupees },
          required: ["categoryId", "amount"],
          additionalProperties: false,
        },
      },
    },
    ["items"],
  ),
  tool("save_recurring_rule", "Create a monthly rule, or edit one with ruleId.", {
    ruleId: str,
    kind: oneOf(RECURRING_KIND_VALUES),
    amount: rupees,
    accountId: str,
    toAccountId: str,
    categoryId: str,
    subcategoryId: str,
    description: str,
    dayOfMonth: num,
    startMonth: month,
    endMonth: month,
    mode: { ...oneOf(RECURRING_MODE_VALUES), description: "auto posts without asking" },
    clear: clearList(["description", "subcategoryId", "endMonth"]),
  }),
  tool(
    "run_recurring",
    "Post or skip a due item, or pause or resume a rule.",
    { ruleId: str, action: oneOf(RECURRING_ACTIONS), month: text("YYYY-MM of the due item"), amount: rupees },
    ["ruleId", "action"],
  ),
  tool("save_category", "Create a category, or rename one with categoryId.", {
    categoryId: str,
    kind: oneOf(CATEGORY_KIND_VALUES),
    parentId: text("To make a subcategory"),
    name: str,
    icon: text("An emoji"),
  }),
  tool("save_account", "Create an account, or edit one with accountId.", {
    accountId: str,
    name: str,
    type: oneOf(ACCOUNT_TYPE_VALUES),
    openingBalance: rupees,
    openingDate: date,
  }),
  tool(
    "reconcile_account",
    "Correct an account's balance to the real one the user states.",
    { accountId: str, balance: rupees, date },
    ["accountId", "balance"],
  ),
  tool(
    "delete_finance_item",
    "Delete transactions, or one budget (by category id), rule, category or account.",
    {
      itemType: oneOf(DELETE_TYPES),
      ids: { type: "array", items: str },
      month: text("Budgets only: YYYY-MM for one month's budget"),
      allMonths: { ...bool, description: "Budgets only: the default budget" },
    },
    ["itemType", "ids"],
  ),
];

const SETUP_NEEDED =
  "The user has not set up the finance tracker yet. Tell them to do it first at [Finance setup](/finance/setup).";

const invalid = (message: string) => new FinanceValidationError("invalid", message);
const gone = (what: string) => new FinanceValidationError("not_found", `That ${what} no longer exists.`);

async function loadSettings(uid: string) {
  const settings = await getFinanceSettingsForUser(uid);
  if (!settings?.setupCompletedAt) throw invalid(SETUP_NEEDED);
  return settings;
}

// ---------------------------------------------------------------------------
// Accounts and categories, by id
// ---------------------------------------------------------------------------

async function loadBook(uid: string) {
  const [accounts, categories, settings] = await Promise.all([
    getFinanceAccountsForUser(uid),
    db.query.financeCategories.findMany({
      where: eq(financeCategories.userId, uid),
      orderBy: [asc(financeCategories.sortOrder), asc(financeCategories.name)],
    }),
    loadSettings(uid),
  ]);
  return {
    accounts: new Map(accounts.map((account) => [account.id, account])),
    categories: new Map(categories.map((category) => [category.id, category])),
    defaultAccountId: settings.defaultAccountId ?? undefined,
  };
}

type Book = Awaited<ReturnType<typeof loadBook>>;

const accountName = (book: Book, id?: string | null) => (id && book.accounts.get(id)?.name) || "No account";

function categoryName(book: Book, id?: string | null, subId?: string | null) {
  const name = id ? book.categories.get(id)?.name : undefined;
  const sub = subId ? book.categories.get(subId)?.name : undefined;
  return [name ?? "No category", sub].filter(Boolean).join(" › ");
}

type Refs = {
  kind: string;
  accountId?: string | null;
  toAccountId?: string | null;
  categoryId?: string | null;
  subcategoryId?: string | null;
};

// A subcategory given as the category is filed under its parent.
function liftSubcategory<T extends { categoryId?: unknown; subcategoryId?: unknown }>(book: Book, refs: T): T {
  const parentId = typeof refs.categoryId === "string" ? book.categories.get(refs.categoryId)?.parentId : null;
  return parentId ? { ...refs, categoryId: parentId, subcategoryId: refs.categoryId } : refs;
}

// The checks the write makes again under its lock, made here first so that the
// user is never shown a card that cannot work.
function checkRefs(book: Book, refs: Refs, stored?: Refs) {
  const wanted = [
    ["accountId", refs.accountId ?? undefined],
    ["toAccountId", refs.toAccountId ?? undefined],
  ] as const;
  const owned = assertOwnedAccounts([...book.accounts.values()], wanted);
  for (const [field, id] of wanted) {
    if (!id) continue;
    const used = id === stored?.accountId || id === stored?.toAccountId;
    assertNotArchived(owned.get(id)!, { field, noun: "account", forNew: !used });
  }
  if (refs.kind !== "income" && refs.kind !== "expense") return;
  for (const [field, id] of [
    ["categoryId", refs.categoryId],
    ["subcategoryId", refs.subcategoryId],
  ] as const) {
    if (!id) continue;
    const category = book.categories.get(id);
    if (!category) throw gone("category");
    assertCategoryMatchesKind(category, refs.kind, field);
    const used = id === stored?.categoryId || id === stored?.subcategoryId;
    assertNotArchived(category, { field, noun: "category", forNew: !used });
    if (field === "categoryId") assertTopLevelCategory(category, field);
    else assertSubcategoryOf(category, refs.categoryId ?? undefined, field);
  }
}

// ---------------------------------------------------------------------------
// Words for the card
// ---------------------------------------------------------------------------

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
// Stored paise as the rupees a form would hold.
const asInput = (minor: number) => (minor / 100).toFixed(2);
const day = (iso: string) => formatIsoDate(iso, { withYear: true });
const quoted = (value?: string | null) => (value ? `“${value}”` : "");

type Described = Refs & {
  amountMinor: number;
  occurredOn: string;
  occurredTime?: string | null;
  description?: string | null;
};

// "₹250 · Food › Groceries · HDFC · 2 Jan 2027 · “Milk”"
function describeTransaction(book: Book, t: Described) {
  const transfer = t.kind === "transfer";
  return [
    formatMoney(t.amountMinor, { sign: t.kind !== "expense" && !transfer }),
    transfer
      ? `${accountName(book, t.accountId)} → ${accountName(book, t.toAccountId)}`
      : t.kind === "adjustment"
        ? `Balance adjustment · ${accountName(book, t.accountId)}`
        : `${categoryName(book, t.categoryId, t.subcategoryId)} · ${accountName(book, t.accountId)}`,
    `${day(t.occurredOn)}${t.occurredTime ? ` ${t.occurredTime}` : ""}`,
    quoted(t.description),
  ]
    .filter(Boolean)
    .join(" · ");
}

// "Amount: ₹250 → ₹300", for each thing that is different.
function differences(rows: [label: string, before: string, after: string][]) {
  const lines = rows
    .filter(([, before, after]) => before !== after)
    .map(([label, before, after]) => `${label}: ${before || "none"} → ${after || "none"}`);
  if (!lines.length) throw invalid("Nothing would change: it already has those values.");
  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const pickMonth = (value: unknown, today: string): MonthKey => {
  const key = value === undefined ? currentMonth(today) : monthSchema.parse(value);
  if (key > currentMonth(today)) throw invalid("That month hasn't started yet.");
  return key;
};

const describeSummary = (summary: MonthSummary) => ({
  month: summary.month,
  carriedForward: formatMoney(summary.carriedForward),
  income: formatMoney(summary.income),
  spent: formatMoney(summary.spent),
  balance: formatMoney(summary.remaining),
  inProgress: summary.isInProgress || undefined,
});

const describeRow = (row: TransactionRow) =>
  given({
    id: row.id,
    date: row.occurredOn,
    time: row.occurredTime,
    kind: row.kind,
    amount: formatMoney(row.amountMinor),
    description: row.description,
    account: row.accountName,
    toAccount: row.toAccountName,
    category: row.categoryName,
    subcategory: row.subcategoryName,
  }) as Input;

const describeDue = (due: Awaited<ReturnType<typeof loadDueRecurring>>["items"]) =>
  due.map(({ ruleId, month: due, dueOn, rule }) =>
    given({
      ruleId,
      month: due,
      dueOn,
      name: rule.description ?? rule.categoryName ?? rule.kind,
      kind: rule.kind,
      amount: formatMoney(rule.amountMinor),
    }),
  );

async function readOverview({ uid, today }: ToolContext, input: Input) {
  const key = pickMonth(input.month, today);
  const [now, before, budgets, due] = await Promise.all([
    getMonthSummaryForUser(uid, key, today),
    getMonthSummaryForUser(uid, addMonths(key, -1), today),
    loadBudgetsView(uid, key, today),
    loadDueRecurring(uid, today),
  ]);
  if (!now) return { month: key, note: "No history for this month." };
  const totals = summariseBudgets(budgets.rows);
  return {
    ...describeSummary(now.total),
    previousMonth: before ? describeSummary(before.total) : undefined,
    budgets: budgets.rows.length
      ? {
          budgeted: formatMoney(totals.budgetedMinor),
          spent: formatMoney(totals.spentMinor),
          left: formatMoney(totals.remainingMinor),
          over: budgets.rows.filter((row) => row.remainingMinor < 0).map((row) => row.name),
        }
      : "None set",
    due: describeDue(due.items),
  };
}

async function findTransactions({ uid, today }: ToolContext, input: Input) {
  const from = input.from === undefined ? undefined : isoDateSchema.parse(input.from);
  const to = input.to === undefined ? undefined : isoDateSchema.parse(input.to);
  if (from && to && from > to) throw invalid("The start date is after the end date.");
  const ranged = from || to;
  const list = (value: unknown) => (value === undefined ? undefined : z.string().parse(value));
  const filters = parseTransactionFilters(
    {
      ...(ranged ? { from: from ?? "1900-01-01", to: to ?? "9999-12-31" } : { range: "all" }),
      kind: list(input.kind),
      account: list(input.accountId),
      category: list(input.categoryId),
      q: list(input.text),
    },
    today,
  );
  const [page, totals] = await Promise.all([
    loadTransactionsPage(uid, filters, null),
    loadTransactionTotals(uid, filters),
  ]);
  const result = {
    total: totals.count,
    spent: formatMoney(totals.spentMinor),
    income: formatMoney(totals.incomeMinor),
    transactions: page.rows.slice(0, MAX_LISTED).map(describeRow),
  };
  while (JSON.stringify(result).length > MAX_LIST_CHARS) result.transactions.pop();
  return result;
}

const describeBreakdown = (sums: ReportData["categorySums"], categories: ReportData["categories"], kind: "income" | "expense") => {
  const { totalMinor, rows } = buildCategoryBreakdown(sums, categories, kind);
  return {
    total: formatMoney(totalMinor),
    categories: rows.map((row) =>
      given({
        categoryId: row.id,
        name: row.name,
        total: formatMoney(row.totalMinor),
        share: `${Math.round(row.share * 100)}%`,
        subcategories: row.children.length
          ? row.children.slice(0, 5).map((child) => `${child.name} ${formatMoney(child.totalMinor)}`)
          : null,
      }),
    ),
  };
};

async function readReport({ uid, today }: ToolContext, input: Input) {
  const kind = z.enum(CATEGORY_KIND_VALUES).parse(input.kind ?? "expense");
  const accountId = input.accountId === undefined ? null : idSchema.parse(input.accountId);
  if (accountId && !(await getFinanceAccountsForUser(uid)).some(({ id }) => id === accountId)) throw gone("account");

  if (input.range === undefined) {
    const key = pickMonth(input.month, today);
    const accountIds = accountId ? [accountId] : undefined;
    const range = { from: key, to: key, accountIds };
    const [sums, categories, top, now, before] = await Promise.all([
      getCategoryMonthSumsForUser(db, uid, range),
      getCategoryInfosForUser(db, uid),
      getTopExpensesForUser(db, uid, { ...monthBounds(key), accountIds }, 5),
      getMonthSummaryForUser(uid, key, today),
      getMonthSummaryForUser(uid, addMonths(key, -1), today),
    ]);
    const spentIn = (summary: typeof now) => {
      const one = accountId ? summary?.byAccount[accountId] : summary?.total;
      return one && { income: formatMoney(one.income), spent: formatMoney(one.spent) };
    };
    return {
      month: key,
      ...spentIn(now),
      previousMonth: spentIn(before),
      [kind]: describeBreakdown(sums, categories, kind),
      biggestSpends: kind === "expense" ? top.map(describeRow) : undefined,
    };
  }

  const range = z.enum(REPORT_RANGE_VALUES).parse(input.range);
  const data = await getReportDataForUser(uid, range, accountId, today);
  if (!data) return { range, note: "No transactions yet." };
  return {
    from: data.resolved.from,
    to: data.resolved.to,
    income: formatMoney(data.kpis.incomeMinor),
    spent: formatMoney(data.kpis.spentMinor),
    net: formatMoney(data.kpis.netMinor),
    averageMonthlySpend: formatMoney(data.kpis.averageMonthlySpendMinor),
    [kind]: describeBreakdown(data.categorySums, data.categories, kind),
    months: data.points.slice(-12).map((point) => ({
      month: point.month,
      income: formatMoney(point.income),
      spent: formatMoney(point.spent),
    })),
    biggestSpends: kind === "expense" ? data.topSpends.slice(0, 5).map(describeRow) : undefined,
  };
}

async function readBudgets({ uid, today }: ToolContext, input: Input) {
  const key = pickMonth(input.month, today);
  const view = await loadBudgetsView(uid, key, today);
  const totals = summariseBudgets(view.rows);
  return {
    month: key,
    budgeted: formatMoney(totals.budgetedMinor),
    spent: formatMoney(totals.spentMinor),
    left: formatMoney(totals.remainingMinor),
    budgets: view.rows.map((row) => ({
      categoryId: row.categoryId,
      name: row.name,
      budget: formatMoney(row.budgetMinor),
      spent: formatMoney(row.spentMinor),
      left: formatMoney(row.remainingMinor),
      used: `${Math.round(row.pct)}%`,
      onlyThisMonth: row.source === "override" || undefined,
    })),
    spentWithoutBudget: view.unbudgeted.map((row) => ({
      categoryId: row.categoryId,
      name: row.name,
      spent: formatMoney(row.spentMinor),
    })),
  };
}

async function readAccounts({ uid, today }: ToolContext) {
  const [book, balances] = await Promise.all([loadBook(uid), loadAccountBalances(uid, today)]);
  return {
    total: formatMoney(sumMinor(Object.values(balances))),
    accounts: [...book.accounts.values()].map((account) => ({
      accountId: account.id,
      name: account.name,
      type: account.type,
      balance: formatMoney(balances[account.id] ?? 0),
      default: account.id === book.defaultAccountId || undefined,
      archived: account.archivedAt ? true : undefined,
    })),
  };
}

async function readRecurring({ uid, today }: ToolContext) {
  const page = await loadRecurringPage(uid, today);
  return {
    due: describeDue(page.due),
    monthlyIncome: formatMoney(page.commitment.incomeMinor),
    monthlySpending: formatMoney(page.commitment.expenseMinor),
    rules: page.rules.map((rule) =>
      given({
        ruleId: rule.id,
        name: rule.description,
        kind: rule.kind,
        amount: formatMoney(rule.amountMinor),
        dayOfMonth: rule.dayOfMonth,
        category: rule.categoryName,
        account: rule.accountName,
        toAccount: rule.toAccountName,
        mode: rule.mode,
        status: rule.status,
        nextDue: rule.nextDue,
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// Changes
// ---------------------------------------------------------------------------

type Prepare = (context: ToolContext, input: Input) => Promise<Change>;

const addTransactions: Prepare = async ({ uid, today, timeZone }, input) => {
  const raw = z
    .array(z.record(z.string(), z.unknown()), { error: "Give at least one transaction." })
    .min(1, "Give at least one transaction.")
    .max(MAX_ADD, `Add at most ${MAX_ADD} at a time.`)
    .parse(input.transactions);
  const book = await loadBook(uid);
  const schema = transactionSchema(today, latestTimeToday(today, timeZone));
  const entries = raw.map((item) => {
    const entry = toTransactionInput(
      schema.parse({
        ...liftSubcategory(book, item),
        occurredOn: item.date ?? today,
        occurredTime: item.time,
        accountId: item.accountId ?? book.defaultAccountId,
      }),
    );
    checkRefs(book, entry);
    return entry;
  });
  const lines = entries.map((entry) => describeTransaction(book, entry));
  return {
    title: entries.length === 1 ? `Add ${entries[0].kind}` : `Add ${count(entries.length, "transaction")}`,
    detail: lines.join("\n"),
    run: async () => {
      const added: string[] = [];
      for (const [at, entry] of entries.entries()) {
        try {
          added.push((await createTransactionCore(uid, entry)).id);
        } catch (error) {
          // Each is saved on its own, so say which ones were.
          if (!added.length) throw error;
          const reason = error instanceof FinanceValidationError ? error.message : "Something went wrong.";
          return {
            ...fail(`Only the first ${added.length} of ${entries.length} were added. Not added: ${lines.slice(at).join("; ")}. ${reason}`),
            changed: true,
          };
        }
      }
      return ok({ added: added.length, ids: added });
    },
  };
};

// The user's transactions with these ids, opened. Throws if one is missing.
async function loadTransactions(uid: string, ids: string[]) {
  const rows = await db
    .select()
    .from(financeTransactions)
    .where(and(eq(financeTransactions.userId, uid), inArray(financeTransactions.id, ids)));
  if (rows.length !== new Set(ids).size) throw gone("transaction");
  const cipher = await userCipher(uid);
  return rows.map((row) => ({
    ...row,
    amountMinor: cipher.openNumber(TXN, "amountMinor", row.amountMinorEnc, row.amountMinor) ?? row.amountMinor,
    description: openDescriptionOf(cipher, TXN, row),
    occurredTime: occurredTimeOf(row.occurredAt),
  }));
}

const updateTransaction: Prepare = async ({ uid, today, timeZone }, input) => {
  const book = await loadBook(uid);
  const [stored] = await loadTransactions(uid, [idSchema.parse(input.transactionId)]);
  const keep = keeper(input);
  const kind = input.kind ?? stored.kind;
  const sameKind = kind === stored.kind;
  const wanted = liftSubcategory(book, input);
  // A category belongs to its kind, and a subcategory to its category.
  const categoryId = wanted.categoryId ?? (sameKind ? stored.categoryId : undefined);
  const subcategoryId =
    wanted.subcategoryId ?? (categoryId === stored.categoryId ? keep("subcategoryId", stored.subcategoryId) : undefined);
  const next = toTransactionInput(
    updateTransactionSchema(today, latestTimeToday(today, timeZone)).parse({
      id: stored.id,
      kind,
      amount: String(input.amount ?? asInput(stored.amountMinor)),
      occurredOn: input.date ?? stored.occurredOn,
      occurredTime: keep("time", stored.occurredTime) ?? "",
      accountId: input.accountId ?? stored.accountId,
      toAccountId: input.toAccountId ?? stored.toAccountId,
      categoryId,
      subcategoryId,
      description: keep("description", stored.description),
    }),
  );
  const after: Described = { accountId: stored.accountId, ...next };
  checkRefs(book, after, stored);
  const row = (t: Described) => ({
    Kind: t.kind,
    Amount: formatMoney(t.amountMinor),
    Date: day(t.occurredOn),
    Time: t.occurredTime ?? "",
    Account: accountName(book, t.accountId),
    "To account": t.toAccountId ? accountName(book, t.toAccountId) : "",
    Category: t.categoryId ? categoryName(book, t.categoryId, t.subcategoryId) : "",
    Description: quoted(t.description),
  });
  const before = row(stored);
  const changes = differences(
    Object.entries(row(after)).map(([label, value]) => [label, before[label as keyof typeof before], value]),
  );
  return {
    title: `Update ${stored.kind} ${[formatMoney(stored.amountMinor), quoted(stored.description)].filter(Boolean).join(" ")}`,
    detail: changes,
    run: async () => {
      await updateTransactionCore(uid, next);
      return ok({ id: stored.id, updated: true });
    },
  };
};

// The first few, and how many more.
function listSome(lines: string[], most = 5) {
  const more = lines.length - most;
  return more > 0 ? [...lines.slice(0, most), `and ${more} more`] : lines;
}

const recategorize: Prepare = async ({ uid }, input) => {
  const book = await loadBook(uid);
  const patch = bulkUpdateTransactionsSchema.parse({ ...liftSubcategory(book, input), ids: input.transactionIds });
  const rows = await loadTransactions(uid, patch.ids);
  const category = patch.categoryId ? book.categories.get(patch.categoryId) : undefined;
  if (patch.categoryId && !category) throw gone("category");
  if (category && rows.some((row) => row.kind !== category.kind)) {
    throw invalid(`“${category.name}” is for ${category.kind} only, and some of these are not ${category.kind}.`);
  }
  checkRefs(book, { ...patch, kind: category?.kind ?? "adjustment" });
  if (patch.accountId && rows.some((row) => row.toAccountId === patch.accountId)) {
    throw invalid("A transfer can't start and end in the same account.");
  }
  const target = [
    category && categoryName(book, patch.categoryId, patch.subcategoryId),
    patch.accountId && accountName(book, patch.accountId),
  ].filter(Boolean);
  return {
    title: `Move ${count(rows.length, "transaction")} to ${target.join(" and ")}`,
    detail: listSome(rows.map((row) => describeTransaction(book, row))).join("\n"),
    run: async () => ok(await bulkUpdateTransactionsCore(uid, patch)),
  };
};

const setBudgets: Prepare = async ({ uid, today }, input) => {
  const key = input.month === undefined ? null : monthSchema.parse(input.month);
  const values = bulkBudgetsSchema.parse({ scope: key ? "month" : "default", month: key, items: input.items });
  const [book, view] = await Promise.all([loadBook(uid), loadBudgetsView(uid, key ?? currentMonth(today), today)]);
  const lines = values.items.map(({ categoryId, amountMinor }) => {
    const category = book.categories.get(categoryId);
    if (!category) throw gone("category");
    if (category.kind !== "expense" || category.parentId) {
      throw invalid(`Budgets go on top-level expense categories, and “${category.name}” is not one.`);
    }
    assertNotArchived(category, { field: "categoryId", noun: "category", forNew: true });
    const row = view.rows.find((budget) => budget.categoryId === categoryId);
    const before = key ? row?.budgetMinor : row?.defaultMinor;
    return `${category.name}: ${before == null ? "none" : formatMoney(before)} → ${formatMoney(amountMinor)}`;
  });
  return {
    title: `Set ${count(lines.length, "budget")} for ${key ? formatMonth(key) : "every month"}`,
    detail: lines.join("\n"),
    run: async () => ok(await setBudgetsBulkCore(uid, values)),
  };
};

const saveRule: Prepare = async ({ uid, today }, input) => {
  const book = await loadBook(uid);
  const stored = input.ruleId
    ? await getRecurringRule(db, uid, ruleTargetSchema.parse({ id: input.ruleId }).id)
    : undefined;
  if (input.ruleId && !stored) throw gone("recurring rule");
  const keep = keeper(input);
  const kind = input.kind ?? stored?.kind;
  const wanted = liftSubcategory(book, input);
  const categoryId = wanted.categoryId ?? (kind === stored?.kind ? stored?.categoryId : undefined);
  const fields = {
    kind,
    amount: String(input.amount ?? (stored ? asInput(stored.amountMinor) : "")),
    accountId: input.accountId ?? stored?.accountId ?? book.defaultAccountId,
    toAccountId: input.toAccountId ?? stored?.toAccountId,
    categoryId,
    subcategoryId:
      wanted.subcategoryId ?? (categoryId === stored?.categoryId ? keep("subcategoryId", stored?.subcategoryId) : undefined),
    description: keep("description", stored?.description),
    dayOfMonth: input.dayOfMonth ?? stored?.dayOfMonth,
    startMonth: input.startMonth ?? stored?.startMonth.slice(0, 7) ?? currentMonth(today),
    endMonth: keep("endMonth", stored?.endMonth?.slice(0, 7)) ?? null,
    mode: input.mode ?? stored?.mode ?? DEFAULT_RECURRING_MODE,
  };
  const row = (rule: Refs & {
    amountMinor: number;
    description?: string | null;
    dayOfMonth: number;
    startMonth: string;
    endMonth?: string | null;
    mode: string;
  }): Record<string, string> => ({
    Kind: rule.kind,
    Amount: formatMoney(rule.amountMinor),
    Name: quoted(rule.description),
    Account: accountName(book, rule.accountId),
    "To account": rule.toAccountId ? accountName(book, rule.toAccountId) : "",
    Category: rule.categoryId ? categoryName(book, rule.categoryId, rule.subcategoryId) : "",
    When: scheduleLabel(rule.dayOfMonth),
    From: formatMonth(rule.startMonth.slice(0, 7) as MonthKey),
    Until: rule.endMonth ? formatMonth(rule.endMonth.slice(0, 7) as MonthKey) : "",
    Posting: RECURRING_MODE_LABELS[rule.mode as RecurringMode],
  });

  if (stored) {
    const values = toRuleInput(updateRecurringRuleSchema(today).parse({ ...fields, id: stored.id }));
    checkRefs(book, values, stored);
    const before = row(stored);
    return {
      title: `Update recurring ${stored.kind} ${quoted(stored.description) || formatMoney(stored.amountMinor)}`,
      detail: differences(Object.entries(row(values)).map(([label, value]) => [label, before[label], value])),
      run: async () => ok(await updateRuleCore(uid, values)),
    };
  }
  const values = toRuleInput(recurringRuleSchema(today).parse(fields));
  checkRefs(book, values);
  return {
    title: `Add recurring ${values.kind}`,
    detail: Object.entries(row(values))
      .filter(([label, value]) => value && label !== "Kind")
      .map(([label, value]) => `${label}: ${value}`)
      .join("\n"),
    run: async () => ok(await createRuleCore(uid, values)),
  };
};

const runRecurring: Prepare = async ({ uid, today }, input) => {
  const action = z.enum(RECURRING_ACTIONS).parse(input.action);
  const { id } = ruleTargetSchema.parse({ id: input.ruleId });
  const page = await loadRecurringPage(uid, today);
  const rule = page.rules.find((entry) => entry.id === id);
  if (!rule) throw gone("recurring rule");
  const name = quoted(rule.description) || rule.categoryName || `recurring ${rule.kind}`;

  if (action === "pause" || action === "resume") {
    if (rule.paused === (action === "pause")) throw invalid(`That rule is already ${rule.paused ? "paused" : "running"}.`);
    return {
      title: `${action === "pause" ? "Pause" : "Resume"} ${name}`,
      detail:
        action === "pause"
          ? "Nothing is posted until it is resumed. What it already posted stays."
          : "Starts again from this month. Months missed while paused are not added.",
      run: async () => {
        await (action === "pause" ? pauseRuleCore(uid, { id }) : resumeRuleCore(uid, { id }, today));
        return ok({ ok: true });
      },
    };
  }

  const wanted = input.month === undefined ? undefined : monthSchema.parse(input.month);
  // The oldest one that is due, unless a month was named.
  const due = page.due
    .filter((item) => item.ruleId === id && (!wanted || item.month === wanted))
    .toSorted((a, b) => a.month.localeCompare(b.month))[0];
  if (!due) throw invalid(`Nothing is due for ${name}${wanted ? ` in ${formatMonth(wanted)}` : ""}.`);
  const occurrence = { ruleId: id, month: due.month };
  if (action === "skip") {
    return {
      title: `Skip ${name} for ${formatMonth(due.month)}`,
      detail: `${formatMoney(rule.amountMinor)} is not added for this month.`,
      run: async () => {
        await skipOccurrenceCore(uid, occurrence, today);
        return ok({ ok: true });
      },
    };
  }
  if (rule.accountArchived) throw invalid("The rule's account is archived. Restore it or edit the rule first.");
  const amountMinor = input.amount === undefined ? undefined : moneySchema.parse(input.amount);
  return {
    title: `Post ${name} for ${formatMonth(due.month)}`,
    detail: [
      formatMoney(amountMinor ?? rule.amountMinor),
      rule.toAccountName ? `${rule.accountName} → ${rule.toAccountName}` : rule.accountName,
      day(due.dueOn),
    ].join(" · "),
    run: async () => ok({ transactionId: (await postOccurrenceCore(uid, { ...occurrence, amountMinor }, today)).transactionId }),
  };
};

const sameName = (a: string, b: string) => normalizeFinanceName(a) === normalizeFinanceName(b);

const saveCategory: Prepare = async ({ uid }, input) => {
  const book = await loadBook(uid);
  const stored = input.categoryId ? book.categories.get(idSchema.parse(input.categoryId)) : undefined;
  if (input.categoryId && !stored) throw gone("category");
  const assertFree = (kind: string, parentId: string | null, name: string) => {
    const clash = [...book.categories.values()].find(
      (other) => other.id !== stored?.id && other.kind === kind && other.parentId === parentId && sameName(other.name, name),
    );
    if (clash) throw invalid(`There is already a category named “${clash.name}” here${clash.archivedAt ? ", archived" : ""}.`);
  };

  if (stored) {
    const values = updateCategorySchema.parse({
      id: stored.id,
      name: input.name ?? stored.name,
      icon: input.icon ?? stored.icon,
      color: stored.color,
    });
    assertFree(stored.kind, stored.parentId, values.name);
    return {
      title: `Update category “${stored.name}”`,
      detail: differences([
        ["Name", stored.name, values.name],
        ["Icon", stored.icon ?? "", values.icon ?? ""],
      ]),
      run: async () => ok({ categoryId: (await updateCategoryCore(uid, values)).id }),
    };
  }

  const parent = input.parentId ? book.categories.get(idSchema.parse(input.parentId)) : undefined;
  if (input.parentId && !parent) throw gone("category");
  const values = categorySchema.parse({
    kind: parent?.kind ?? input.kind,
    parentId: parent?.id,
    name: input.name,
    icon: input.icon,
  });
  if (parent) {
    assertCategoryDepth(parent, values.kind);
    assertNotArchived(parent, { field: "parentId", noun: "category", forNew: true });
  }
  assertFree(values.kind, values.parentId, values.name);
  return {
    title: `Add category “${values.name}”`,
    detail: parent ? `Under “${parent.name}”` : values.kind === "income" ? "For income" : "For expenses",
    run: async () => ok({ categoryId: (await createCategoryCore(uid, values)).id }),
  };
};

const saveAccount: Prepare = async ({ uid }, input) => {
  const book = await loadBook(uid);
  const stored = input.accountId ? book.accounts.get(idSchema.parse(input.accountId)) : undefined;
  if (input.accountId && !stored) throw gone("account");
  const fields = {
    name: input.name ?? stored?.name,
    type: input.type ?? stored?.type ?? DEFAULT_ACCOUNT_TYPE,
    icon: stored?.icon,
    color: stored?.color,
    openingBalance: String(input.openingBalance ?? (stored ? asInput(stored.openingBalanceMinor) : "")),
    openingDate: input.openingDate ?? stored?.openingDate,
  };
  const values = stored ? updateAccountSchema.parse({ id: stored.id, ...fields }) : accountSchema.parse(fields);
  const clash = [...book.accounts.values()].find((other) => other.id !== stored?.id && sameName(other.name, values.name));
  if (clash) throw invalid(`There is already an account named “${clash.name}”${clash.archivedAt ? ", archived" : ""}.`);

  const typeLabel = (type: string) => ACCOUNT_TYPE_LABELS[type as AccountType];
  if (stored) {
    if (values.openingDate) {
      const first = await getAccountFirstActivityForUser(uid);
      assertOpeningDateBeforeFirstTxn(values.openingDate, first[stored.id] ?? null);
    }
    return {
      title: `Update account “${stored.name}”`,
      detail: differences([
        ["Name", stored.name, values.name],
        ["Type", typeLabel(stored.type), typeLabel(values.type)],
        ["Opening balance", formatMoney(stored.openingBalanceMinor), formatMoney(values.openingBalanceMinor)],
        ["Opening date", stored.openingDate ?? "", values.openingDate ?? ""],
      ]),
      run: async () => ok({ accountId: (await updateAccountCore(uid, { ...values, id: stored.id })).id }),
    };
  }
  return {
    title: `Add account “${values.name}”`,
    detail: `${typeLabel(values.type)}, opening balance ${formatMoney(values.openingBalanceMinor)}`,
    run: async () => ok({ accountId: (await createAccountCore(uid, values)).id }),
  };
};

const reconcile: Prepare = async ({ uid, today }, input) => {
  const values = reconcileSchema(today).parse({
    accountId: input.accountId,
    onDate: input.date ?? today,
    // Rupees with at most two decimals; anything finer is refused as not whole paise.
    actualBalanceMinor: Number((z.number({ error: "Give the real balance in rupees." }).parse(input.balance) * 100).toFixed(4)),
  });
  const book = await loadBook(uid);
  const { computedMinor } = await previewReconcileCore(uid, values);
  const difference = values.actualBalanceMinor - computedMinor;
  const name = accountName(book, values.accountId);
  if (difference === 0) throw invalid(`“${name}” already shows ${formatMoney(computedMinor)}. Nothing to correct.`);
  return {
    title: `Match “${name}” to ${formatMoney(values.actualBalanceMinor)}`,
    detail: `Shows ${formatMoney(computedMinor)} on ${day(values.onDate)}. Adds an adjustment of ${formatMoney(difference, { sign: true })}.`,
    run: async () => {
      const result = await reconcileAccountCore(uid, values, today);
      return ok({ balance: formatMoney(result.actualMinor), adjustment: formatMoney(result.differenceMinor, { sign: true }) });
    },
  };
};

const deleteItem: Prepare = async ({ uid, today }, input) => {
  const type = z.enum(DELETE_TYPES).parse(input.itemType);
  const { ids } = deleteTransactionsSchema.parse({ ids: input.ids });
  const book = await loadBook(uid);

  if (type === "transactions") {
    const rows = await loadTransactions(uid, ids);
    return {
      title: `Delete ${count(rows.length, "transaction")}`,
      detail: listSome(rows.map((row) => describeTransaction(book, row)), 10).join("\n"),
      run: async () => ok({ deleted: (await deleteTransactionsCore(uid, ids)).length }),
    };
  }

  if (ids.length > 1) throw invalid("Delete these one at a time.");
  const [id] = ids;
  const done = async (remove: Promise<unknown>) => {
    await remove;
    return ok({ ok: true });
  };

  switch (type) {
    case "budget": {
      const category = book.categories.get(id);
      if (!category) throw gone("category");
      if (input.month === undefined && input.allMonths !== true) {
        throw invalid("Say which budget: one month's (month), or the default for every month (allMonths true).");
      }
      const key = input.allMonths === true ? null : monthSchema.parse(input.month);
      const view = await loadBudgetsView(uid, key ?? currentMonth(today), today);
      const row = view.rows.find((budget) => budget.categoryId === id);
      const stored = key ? row?.overrideMinor : row?.defaultMinor;
      if (stored == null) {
        throw invalid(`“${category.name}” has no budget ${key ? `of its own for ${formatMonth(key)}` : "for every month"}.`);
      }
      return {
        title: `Delete budget for “${category.name}”`,
        detail: `${formatMoney(stored)}, ${key ? `${formatMonth(key)} only` : "every month"}`,
        run: () => done(clearBudgetCore(uid, { categoryId: id, scope: key ? "month" : "default", month: key })),
      };
    }
    case "recurring_rule": {
      const rule = await getRecurringRule(db, uid, id);
      if (!rule) throw gone("recurring rule");
      return {
        title: `Delete recurring ${rule.kind} ${quoted(rule.description) || formatMoney(rule.amountMinor)}`,
        detail: `${formatMoney(rule.amountMinor)}, ${scheduleLabel(rule.dayOfMonth)}. What it already posted stays.`,
        run: () => done(deleteRuleCore(uid, { id })),
      };
    }
    case "category": {
      const category = book.categories.get(id);
      if (!category) throw gone("category");
      const used = describeUsage(await getCategoryReferences(db, uid, category));
      if (used) {
        throw invalid(`“${category.name}” is used by ${used}. The user can merge or archive it at [Categories](/finance/settings/categories).`);
      }
      const children = [...book.categories.values()].filter((child) => child.parentId === id);
      return {
        title: `Delete category “${category.name}”`,
        detail: children.length ? `With ${children.map((child) => child.name).join(", ")}` : "Nothing uses it",
        run: () => done(deleteCategoryCore(uid, id)),
      };
    }
    case "account": {
      const account = book.accounts.get(id);
      if (!account) throw gone("account");
      const [first, { rules }] = await Promise.all([getAccountFirstActivityForUser(uid), loadRecurringPage(uid, today)]);
      if (first[id] || rules.some((rule) => rule.accountId === id || rule.toAccountId === id)) {
        throw invalid(`“${account.name}” is in use. The user can archive it, or move what it holds, at [Accounts](/finance/accounts).`);
      }
      return {
        title: `Delete account “${account.name}”`,
        detail: `Opening balance ${formatMoney(account.openingBalanceMinor)}, no transactions`,
        run: () => done(deleteAccountCore(uid, id)),
      };
    }
  }
};

const CHANGES: Record<string, Prepare> = {
  add_transactions: addTransactions,
  update_transaction: updateTransaction,
  recategorize_transactions: recategorize,
  set_budgets: setBudgets,
  save_recurring_rule: saveRule,
  run_recurring: runRecurring,
  save_category: saveCategory,
  save_account: saveAccount,
  reconcile_account: reconcile,
  delete_finance_item: deleteItem,
};

// The tools that wait for the user: all of those that change something.
export const FINANCE_CHANGE_TOOLS = Object.keys(CHANGES);

export async function financeChange(name: string, rawInput: unknown, context: ToolContext): Promise<Change> {
  await loadSettings(context.uid);
  return CHANGES[name](context, given(rawInput ?? {}) as Input);
}

export async function runFinanceTool(name: string, rawInput: unknown, context: ToolContext): Promise<ToolResult> {
  if (Object.hasOwn(CHANGES, name)) return (await financeChange(name, rawInput, context)).run();

  const input = given(rawInput ?? {}) as Input;
  await loadSettings(context.uid);
  switch (name) {
    case "get_finance_overview":
      return ok(await readOverview(context, input));
    case "find_transactions":
      return ok(await findTransactions(context, input));
    case "get_spending_report":
      return ok(await readReport(context, input));
    case "get_budgets":
      return ok(await readBudgets(context, input));
    case "get_accounts":
      return ok(await readAccounts(context));
    case "get_recurring":
      return ok(await readRecurring(context));
    default:
      return fail(`Unknown tool: ${name}`);
  }
}

// The snapshot is paid for on every message, so a long list is cut off.
const SNAPSHOT_CATEGORIES = 60;

// What the model is given when the finance tracker is open (lib/ai/context.ts):
// how to work in it, and the names and ids to work with. No amounts.
export async function financeSnapshot(uid: string): Promise<string> {
  const settings = await getFinanceSettingsForUser(uid);
  if (!settings?.setupCompletedAt) return `FINANCE TRACKER\n${SETUP_NEEDED}`;
  const book = await loadBook(uid);
  const accounts = [...book.accounts.values()].filter((account) => !account.archivedAt);
  const categories = [...book.categories.values()].filter((category) => !category.archivedAt);
  const top = categories.filter((category) => !category.parentId);
  const lines = top.slice(0, SNAPSHOT_CATEGORIES).map((category) => {
    const subs = categories
      .filter((child) => child.parentId === category.id)
      .map((child) => `${child.id} "${child.name}"`);
    return `- ${category.id} "${category.name}" (${category.kind})${subs.length ? ` subcategories: ${subs.join(", ")}` : ""}`;
  });
  return `FINANCE TRACKER
- Every change here waits for the user's button. Call the tool straight away, without asking first; then say in one sentence that it is waiting. Never say it is done.
- Amounts are rupees. Pick the closest category below; if none fits, ask. Put all transactions of one message in one add_transactions call.
- Do not add up amounts yourself: the results hold the totals.
- A new category or account exists only after the user confirms it, so nothing else can use it in the same reply.
Accounts:
${accounts.map((account) => `- ${account.id} "${account.name}"${account.id === book.defaultAccountId ? " (default)" : ""}`).join("\n") || "- (none)"}
Categories:
${lines.join("\n") || "- (none)"}${top.length > SNAPSHOT_CATEGORIES ? `\n- ${top.length - SNAPSHOT_CATEGORIES} more, not shown` : ""}`;
}
