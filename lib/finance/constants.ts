// Shared value sets for the finance module. The Drizzle schema
// (lib/db/finance-schema.ts — DB CHECK constraints), the Zod schemas and the UI
// all read these arrays, so a value and its label are declared exactly once.
//
// Every array that backs a CHECK constraint needs a new Drizzle migration when
// a value is added: run `npm run db:generate` and apply it, otherwise Postgres
// rejects inserts with the new value. Kinds are text + CHECK rather than a
// Postgres enum, so that migration is a CHECK change, not an enum migration.
//
// Icons are deliberately not defined here; they live in lib/finance/nav.ts.

// ---------------------------------------------------------------------------
// Transactions and categories
// ---------------------------------------------------------------------------

export const TRANSACTION_KIND_VALUES = ["income", "expense", "transfer", "adjustment"] as const;
export type TransactionKind = (typeof TRANSACTION_KIND_VALUES)[number];
export const TRANSACTION_KIND_LABELS: Record<TransactionKind, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
  adjustment: "Adjustment",
};

export const CATEGORY_KIND_VALUES = ["income", "expense"] as const;
export type CategoryKind = (typeof CATEGORY_KIND_VALUES)[number];
export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  income: "Income",
  expense: "Expense",
};

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const ACCOUNT_TYPE_VALUES = ["bank", "cash", "wallet", "card", "other"] as const;
export type AccountType = (typeof ACCOUNT_TYPE_VALUES)[number];
export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  bank: "Bank",
  cash: "Cash",
  wallet: "Wallet",
  card: "Card",
  other: "Other",
};
export const DEFAULT_ACCOUNT_TYPE: AccountType = "bank";

// ---------------------------------------------------------------------------
// Recurring
// ---------------------------------------------------------------------------

// Recurring rules never create adjustments.
export const RECURRING_KIND_VALUES = ["income", "expense", "transfer"] as const;
export type RecurringKind = (typeof RECURRING_KIND_VALUES)[number];
export const RECURRING_KIND_LABELS: Record<RecurringKind, string> = {
  income: "Income",
  expense: "Expense",
  transfer: "Transfer",
};

export const RECURRING_MODE_VALUES = ["confirm", "auto"] as const;
export type RecurringMode = (typeof RECURRING_MODE_VALUES)[number];
export const RECURRING_MODE_LABELS: Record<RecurringMode, string> = {
  confirm: "Ask me to confirm",
  auto: "Post automatically",
};
export const DEFAULT_RECURRING_MODE: RecurringMode = "confirm";

export const RECURRING_OCCURRENCE_STATUS_VALUES = ["posted", "skipped"] as const;
export type RecurringOccurrenceStatus = (typeof RECURRING_OCCURRENCE_STATUS_VALUES)[number];
export const RECURRING_OCCURRENCE_STATUS_LABELS: Record<RecurringOccurrenceStatus, string> = {
  posted: "Posted",
  skipped: "Skipped",
};

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export const IMPORT_FORMAT_VALUES = ["monthly_sheets", "money_manager"] as const;
export type ImportFormat = (typeof IMPORT_FORMAT_VALUES)[number];
export const IMPORT_FORMAT_LABELS: Record<ImportFormat, string> = {
  monthly_sheets: "Monthly sheets",
  money_manager: "Money Manager export",
};

export const IMPORT_STATUS_VALUES = ["completed", "failed", "undone"] as const;
export type ImportStatus = (typeof IMPORT_STATUS_VALUES)[number];
export const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  completed: "Completed",
  failed: "Failed",
  undone: "Undone",
};

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

// Budget meter thresholds, in % of the budget used (spec 8 FT-BUDGET-03):
// below WARNING is neutral, WARNING to OVER is a warning, above OVER is over
// budget. Every page that colours a budget reads these.
export const BUDGET_WARNING_PCT = 80;
export const BUDGET_OVER_PCT = 100;

export const BUDGET_LEVEL_VALUES = ["neutral", "warning", "over"] as const;
export type BudgetLevel = (typeof BUDGET_LEVEL_VALUES)[number];

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export const REPORT_RANGE_VALUES = ["3m", "6m", "12m", "ytd", "all"] as const;
export type ReportRange = (typeof REPORT_RANGE_VALUES)[number];
export const REPORT_RANGE_LABELS: Record<ReportRange, string> = {
  "3m": "3 months",
  "6m": "6 months",
  "12m": "12 months",
  ytd: "Year to date",
  all: "All time",
};

// ---------------------------------------------------------------------------
// Money and limits
// ---------------------------------------------------------------------------

// INR only in v1. A constant, not a column: there is no multi-currency.
export const DEFAULT_CURRENCY = "INR";

// Amounts are integer paise (1 rupee = 100 paise).
export const FINANCE_LIMITS = {
  // ₹1 crore. Mirrored by the abs(amountMinor) CHECK on FinanceTransaction.
  maxAmountMinor: 1_00_00_000_00,
  minAmountMinor: 1,
  maxDescription: 200,
  maxNameLength: 60,
  maxYearsBack: 10,
  importMaxRows: 20_000,
  importMaxSheets: 60,
  importMaxBytes: 5 * 1024 * 1024,
} as const;
