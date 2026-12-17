// Response shapes of the /api/v1/finance routes (mirrors the route handlers).
import type { TransactionFormData } from "@/lib/finance/transaction-form";
import type { AccountType, CategoryKind, ReportRange, TransactionKind } from "@/lib/finance/constants";
import type { CarryForwardExplanation } from "@/lib/finance/carry-forward";
import type { RuleSuggestion } from "@/lib/finance/recurring";
import type { BalanceAdjustment, CategoryInfo, CategoryMonthSum, MonthComparison, MonthlyPoint, ReportKpis } from "@/lib/finance/reports";
import type { LedgerMonth, MonthSummary } from "@/lib/finance/ledger";
import type { ChainRow, Statement } from "@/lib/finance/months";
import type { MonthKey } from "@/lib/finance/month";
import type { AccountStrip, OverviewMonthState, TrendPoint } from "@/lib/finance/overview";

export type SetupCategory = { key: string; kind: CategoryKind; name: string; icon: string; subcategories: string[] };

export type SetupStatus = {
  setupComplete: boolean;
  defaultAccountId: string | null;
  accountCount: number;
  categories: SetupCategory[];
};

// ---- Overview (GET /finance/overview). Declared here: view-data.ts and the query modules are server code. ----

export type Section<T> = { ok: true; data: T } | { ok: false };

export type TransactionListItem = {
  id: string; kind: TransactionKind; amountMinor: number; occurredOn: string; description: string | null;
  accountName: string; toAccountName: string | null; categoryName: string | null; categoryIcon: string | null;
};

export type ResolvedBudget = {
  categoryId: string; name: string; icon: string | null; color: string | null; budgetMinor: number; source: "default" | "override";
  defaultMinor: number | null; overrideMinor: number | null; spentMinor: number; remainingMinor: number; pct: number;
};

export type RecurringRuleView = {
  id: string; kind: string; mode: string; paused: boolean; amountMinor: number; description: string | null; dayOfMonth: number;
  startMonth: string; endMonth: string | null; accountId: string; accountName: string; accountArchived: boolean;
  toAccountId: string | null; toAccountName: string | null; categoryId: string | null; subcategoryId: string | null;
  categoryName: string | null; categoryIcon: string | null;
};
export type DueRecurringItem = { ruleId: string; month: MonthKey; dueOn: string; rule: RecurringRuleView };
export type DueRecurring = { ruleCount: number; items: DueRecurringItem[] };

export type OverviewData = {
  month: MonthKey; today: string; isCurrentMonth: boolean; historyStart: MonthKey | null; state: OverviewMonthState;
  hero: Section<{ summary: MonthSummary; previous: MonthKey; next: MonthKey } | null>;
  accounts: Section<AccountStrip | null>;
  budgets: Section<{ top: ResolvedBudget[]; count: number } | null>;
  due: Section<DueRecurring | null>;
  recent: Section<TransactionListItem[] | null>;
  trend: Section<TrendPoint[]>;
};

// ---- Transactions (GET /finance/transactions, /transactions/form-data) ----
export type TransactionRow = TransactionListItem & {
  accountId: string; toAccountId: string | null; categoryId: string | null; subcategoryId: string | null;
  subcategoryName: string | null; imported: boolean; recurring: boolean;
};
export type TransactionTotals = { count: number; incomeMinor: number; spentMinor: number };
export type TransactionsPage = { rows: TransactionRow[]; nextCursor: string | null; totals?: TransactionTotals };
export type FormData = TransactionFormData;
export type DeleteResult = { count: number; totalMinor: number; undoToken: string };

// ---- Months (GET /finance/months, /months/:month, /months/:month/carry-forward) ----
export type ChainResponse = { start: MonthKey | null; accountId: string | null; fellBack: boolean; rows: ChainRow[] };
export type StatementResponse = {
  month: MonthKey; start: MonthKey | null; accountId: string | null; fellBack: boolean;
  summary: MonthSummary | null; statement: Statement<TransactionRow> | null;
};
export type { CarryForwardExplanation };

// ---- Accounts (GET /finance/accounts, /finance/balances) ----
export type AccountRow = {
  id: string; name: string; type: AccountType; icon: string | null; color: string | null; openingBalanceMinor: number;
  openingDate: string | null; archivedAt: string | null; firstActivityOn: string | null; sortOrder?: number;
};
export type BalancesResponse = { asOf: string; balances: Record<string, number> };
export type ReconcileResult = { computedMinor: number; actualMinor: number; differenceMinor: number; transactionId: string | null };

// ---- Budgets and recurring ----
export type { BudgetsView } from "@/lib/finance/budgets";
export type RuleRow = RecurringRuleView & { status: "active" | "paused" | "ended"; nextDue: string | null };
export type UpcomingItem = { ruleId: string; month: MonthKey; dueOn: string; rule: RuleRow };
export type RecurringPage = {
  rules: RuleRow[]; due: DueRecurringItem[]; upcoming: UpcomingItem[];
  commitment: { incomeMinor: number; expenseMinor: number }; suggestions: RuleSuggestion[];
};
export type CopyPlan = { toCreate: { categoryId: string; amountMinor: number }[]; toOverwrite: { categoryId: string; amountMinor: number }[] };

// ---- Reports (GET /finance/reports) ----

export type ReportData = {
  range: ReportRange; resolved: { from: MonthKey; to: MonthKey; [k: string]: unknown }; kpis: ReportKpis; months: LedgerMonth[];
  points: MonthlyPoint[]; byAccount: Record<string, LedgerMonth[]>; categorySums: CategoryMonthSum[]; categories: CategoryInfo[];
  adjustments: (BalanceAdjustment & { accountName?: string })[]; topSpends: TransactionRow[];
};
export type ReportsResponse = { range: ReportRange; accountId: string | null; fellBack: boolean; data: ReportData | null; comparison: MonthComparison | null };

// ---- Categories and settings ----
export type CategoryUsage = { transactions: number; yearMinor: number; budgets: number; rules: number; mappings: number };
export type CategoryNode = {
  id: string; kind: CategoryKind; parentId: string | null; name: string; icon: string | null; color: string | null;
  sortOrder: number; archived: boolean; usage: CategoryUsage;
};
export type FinanceSettings = { setupComplete: boolean; defaultAccountId: string | null; weekStartsOn: number };
