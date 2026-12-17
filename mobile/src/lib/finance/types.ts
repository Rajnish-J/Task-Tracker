// Response shapes of the /api/v1/finance routes (mirrors the route handlers).
import type { TransactionFormData } from "@/lib/finance/transaction-form";
import type { AccountType, CategoryKind, ImportFormat, ReportRange, TransactionKind } from "@/lib/finance/constants";
import type { CarryForwardExplanation } from "@/lib/finance/carry-forward";
import type { RuleSuggestion } from "@/lib/finance/recurring";
import type { BalanceAdjustment, CategoryInfo, CategoryMonthSum, MonthComparison, MonthlyPoint, ReportKpis } from "@/lib/finance/reports";
import type { LedgerMonth, MonthSummary } from "@/lib/finance/ledger";
import type { ChainRow, Statement } from "@/lib/finance/months";
import type { ImportDecisions } from "@/lib/finance/import/decisions";
import type { AccountRef, CategoryRef, MappingChoice, MappingKeyUsage, MappingOrigin } from "@/lib/finance/import/mapping";
import type { RowIssue, SheetInfo } from "@/lib/finance/import/types";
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

// ---- Import (POST /finance/import/preview and /commit; GET /finance/import) ----
// Declared here, not imported from preview-types.ts: that file reaches plan.ts and node:crypto (server code).
export type RowStatus = "new" | "checkpoint" | "possible_duplicate" | "already_imported" | "error" | "blocked";
export type PreviewRow = {
  key: string; sheet: string; rowNumber: number; date: string; kind: "income" | "expense" | "transfer"; category: string;
  subcategory: string | null; description: string; amountMinor: number; account: string; toAccount: string | null; status: RowStatus;
  included: boolean; message: string | null; match: { date: string; description: string; amountMinor: number } | null;
};
export type ImportPreview = {
  fileName: string; fileHash: string; format: ImportFormat; sheets: SheetInfo[]; hasSummary: boolean;
  dateRange: { min: string; max: string } | null; decisions: ImportDecisions; categories: CategoryRef[]; accountOptions: AccountRef[];
  categoryMappings: { usage: MappingKeyUsage; origin: MappingOrigin; choice: MappingChoice | null }[];
  accountMappings: { source: string; count: number; target: string | null; origin: "name" | "alias" | "unmapped" }[];
  rows: PreviewRow[];
  counts: {
    considered: number; newRows: number; checkpoints: number; openings: number; adjustments: number; matches: number;
    alreadyImported: number; possibleDuplicates: number; excluded: number; errors: number; blocked: number;
  };
  months: { month: string; incomeMinor: number; spentMinor: number; matchesSummary: boolean | null }[];
  blockers: string[]; errors: RowIssue[]; warnings: RowIssue[];
};
export type ImportResult = {
  batchId: string; fileName: string; inserted: number; adjustments: number; openings: number; matches: number;
  duplicates: number; errors: number; createdAccounts: number;
};
export type ImportHistoryRow = {
  id: string; fileName: string; format: string; createdAt: string; status: "completed" | "failed" | "undone"; totalRows: number;
  insertedRows: number; adjustmentRows: number; checkpointRows: number; duplicateRows: number; errorRows: number;
  liveTransactions: number; editedTransactions: number; blockedBy: { id: string; fileName: string } | null;
};
