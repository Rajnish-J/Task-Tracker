// SQL for recurring rules and their due items (spec 9 FT-RECUR-02, read
// side). User-scoped and explicit about the user id, like ledger-queries.

import { and, eq, gte, inArray, isNotNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import {
  financeAccounts,
  financeCategories,
  financeRecurringOccurrences,
  financeRecurringRules,
  financeTransactions,
} from "@/lib/db/finance-schema";
import type { RecurringKind } from "@/lib/finance/constants";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { toMinor } from "@/lib/finance/money";
import { userCipher } from "@/lib/security/cipher";
import { addMonths, currentMonth, type MonthKey } from "@/lib/finance/month";
import { normalizeFinanceName } from "@/lib/finance/text";
import {
  dueOccurrences,
  monthlyCommitment,
  nextDueDate,
  ruleStatus,
  SUGGESTION_WINDOW_MONTHS,
  suggestRules,
  upcomingOccurrences,
  type HistoryRow,
  type RuleStatus,
  type RuleSuggestion,
} from "@/lib/finance/recurring";

const r = financeRecurringRules;
const toAccount = alias(financeAccounts, "toAccount");

export type RecurringRuleView = {
  id: string;
  kind: RecurringKind;
  mode: string;
  paused: boolean;
  amountMinor: number;
  description: string | null;
  dayOfMonth: number;
  startMonth: string;
  endMonth: string | null;
  accountId: string;
  accountName: string;
  // The rule's account, or its transfer target, is archived.
  accountArchived: boolean;
  toAccountId: string | null;
  toAccountName: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
};

export async function getRecurringRules(executor: LedgerExecutor, userId: string): Promise<RecurringRuleView[]> {
  const rows = await executor
    .select({
      id: r.id,
      kind: r.kind,
      mode: r.mode,
      pausedAt: r.pausedAt,
      amountMinor: r.amountMinor,
      amountMinorEnc: r.amountMinorEnc,
      description: r.description,
      descriptionEnc: r.descriptionEnc,
      dayOfMonth: r.dayOfMonth,
      startMonth: r.startMonth,
      endMonth: r.endMonth,
      accountId: r.accountId,
      accountName: financeAccounts.name,
      accountNameEnc: financeAccounts.nameEnc,
      accountArchivedAt: financeAccounts.archivedAt,
      toAccountArchivedAt: toAccount.archivedAt,
      toAccountId: r.toAccountId,
      toAccountName: toAccount.name,
      toAccountNameEnc: toAccount.nameEnc,
      categoryId: r.categoryId,
      subcategoryId: r.subcategoryId,
      categoryName: financeCategories.name,
      categoryIcon: financeCategories.icon,
    })
    .from(r)
    .innerJoin(financeAccounts, eq(financeAccounts.id, r.accountId))
    .leftJoin(toAccount, eq(toAccount.id, r.toAccountId))
    .leftJoin(financeCategories, eq(financeCategories.id, r.categoryId))
    .where(eq(r.userId, userId));
  const cipher = await userCipher(userId);
  return rows.map(
    ({ pausedAt, accountArchivedAt, toAccountArchivedAt, amountMinorEnc, descriptionEnc, accountNameEnc, toAccountNameEnc, ...row }) => ({
    ...row,
    description: cipher.openText("FinanceRecurringRule", "description", descriptionEnc, row.description),
    accountName: cipher.openText("FinanceAccount", "name", accountNameEnc, row.accountName) ?? row.accountName,
    toAccountName:
      row.toAccountName === null
        ? null
        : (cipher.openText("FinanceAccount", "name", toAccountNameEnc, row.toAccountName) ?? row.toAccountName),
    accountArchived: accountArchivedAt !== null || toAccountArchivedAt !== null,
    kind: row.kind as RecurringKind,
    paused: pausedAt !== null,
    amountMinor: toMinor(cipher.openNumber("FinanceRecurringRule", "amountMinor", amountMinorEnc, row.amountMinor)),
  }),
  );
}

export async function getRecurringOccurrences(
  executor: LedgerExecutor,
  userId: string,
): Promise<{ ruleId: string; month: string }[]> {
  return executor
    .select({ ruleId: financeRecurringOccurrences.ruleId, month: financeRecurringOccurrences.month })
    .from(financeRecurringOccurrences)
    .where(eq(financeRecurringOccurrences.userId, userId));
}

export type DueRecurringItem = {
  ruleId: string;
  month: MonthKey;
  dueOn: string;
  rule: RecurringRuleView;
};

export type DueRecurring = { ruleCount: number; items: DueRecurringItem[] };

// Confirm-mode items due as of `today`, with what the card shows.
export async function getDueRecurringForUser(
  executor: LedgerExecutor,
  userId: string,
  today: string,
): Promise<DueRecurring> {
  const [rules, occurrences] = await Promise.all([
    getRecurringRules(executor, userId),
    getRecurringOccurrences(executor, userId),
  ]);
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const items = dueOccurrences(rules, occurrences, today).map((item) => ({ ...item, rule: byId.get(item.ruleId)! }));
  return { ruleCount: rules.length, items };
}

// One rule of the user, or undefined.
export async function getRecurringRule(executor: LedgerExecutor, userId: string, ruleId: string) {
  const [rule] = await executor
    .select()
    .from(r)
    .where(and(eq(r.id, ruleId), eq(r.userId, userId)));
  if (!rule) return rule;
  const cipher = await userCipher(userId);
  return {
    ...rule,
    amountMinor: toMinor(cipher.openNumber("FinanceRecurringRule", "amountMinor", rule.amountMinorEnc, rule.amountMinor)),
    description: cipher.openText("FinanceRecurringRule", "description", rule.descriptionEnc, rule.description),
  };
}

// A rule as the Recurring page lists it.
export type RuleRow = RecurringRuleView & { status: RuleStatus; nextDue: string | null };

function buildRuleRows(rules: RecurringRuleView[], occurrences: { ruleId: string; month: string }[]): RuleRow[] {
  return rules
    .map((rule) => ({ ...rule, status: ruleStatus(rule, occurrences), nextDue: nextDueDate(rule, occurrences) }))
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth || (a.description ?? "").localeCompare(b.description ?? ""));
}

export type UpcomingRecurringItem = { ruleId: string; month: MonthKey; dueOn: string; rule: RuleRow };

export type RecurringPage = {
  rules: RuleRow[];
  due: DueRecurringItem[];
  upcoming: UpcomingRecurringItem[];
  commitment: { incomeMinor: number; expenseMinor: number };
  suggestions: RuleSuggestion[];
};

// Described income and expense rows since `since`, the input of suggestRules.
async function getSuggestionHistory(executor: LedgerExecutor, userId: string, since: string): Promise<HistoryRow[]> {
  const t = financeTransactions;
  const rows = await executor
    .select({
      kind: t.kind,
      amountMinor: t.amountMinor,
      amountMinorEnc: t.amountMinorEnc,
      occurredOn: t.occurredOn,
      description: t.description,
      descriptionEnc: t.descriptionEnc,
      accountId: t.accountId,
      categoryId: t.categoryId,
      subcategoryId: t.subcategoryId,
    })
    .from(t)
    .where(
      and(eq(t.userId, userId), inArray(t.kind, ["income", "expense"]), gte(t.occurredOn, since), or(isNotNull(t.description), isNotNull(t.descriptionEnc))),
    );
  const cipher = await userCipher(userId);
  return rows.flatMap(({ amountMinorEnc, descriptionEnc, ...row }) => {
    const description = cipher.openText("FinanceTransaction", "description", descriptionEnc, row.description);
    if (description === null) return [];
    return [
      {
        ...row,
        description,
        amountMinor: toMinor(cipher.openNumber("FinanceTransaction", "amountMinor", amountMinorEnc, row.amountMinor)),
      },
    ];
  });
}

// Everything the Recurring page shows, from one read of the rules and their
// occurrences: the rules, what is due, what is coming in the next 30 days and
// the monthly commitment.
export async function getRecurringPageForUser(
  executor: LedgerExecutor,
  userId: string,
  today: string,
): Promise<RecurringPage> {
  const since = `${addMonths(currentMonth(today), -(SUGGESTION_WINDOW_MONTHS - 1))}-01`;
  const [rules, occurrences, history] = await Promise.all([
    getRecurringRules(executor, userId),
    getRecurringOccurrences(executor, userId),
    getSuggestionHistory(executor, userId, since),
  ]);
  const rows = buildRuleRows(rules, occurrences);
  const byId = new Map(rows.map((row) => [row.id, row]));
  return {
    rules: rows,
    due: dueOccurrences(rules, occurrences, today).map((item) => ({ ...item, rule: byId.get(item.ruleId)! })),
    upcoming: upcomingOccurrences(rules, occurrences, today).map((item) => ({ ...item, rule: byId.get(item.ruleId)! })),
    commitment: monthlyCommitment(rows),
    suggestions: suggestRules(history, rules, today, normalizeFinanceName),
  };
}
