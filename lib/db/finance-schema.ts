import { createId } from "@paralleldrive/cuid2";
import { type AnyColumn, relations, type SQL, sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Relative imports (not "@/"): drizzle-kit loads this file without the
// tsconfig path aliases.
import {
  ACCOUNT_TYPE_VALUES,
  CATEGORY_KIND_VALUES,
  DEFAULT_ACCOUNT_TYPE,
  DEFAULT_RECURRING_MODE,
  FINANCE_LIMITS,
  IMPORT_FORMAT_VALUES,
  IMPORT_STATUS_VALUES,
  RECURRING_KIND_VALUES,
  RECURRING_MODE_VALUES,
  RECURRING_OCCURRENCE_STATUS_VALUES,
  TRANSACTION_KIND_VALUES,
} from "../finance/constants";
import { user } from "./schema";

// ---------------------------------------------------------------------------
// Finance module (spec/finance, spec 1). Personal-only: every row is owned by
// exactly one user and is never team-owned.
//
// Money is integer paise in bigint columns (mode "number"); never floats.
// Balances are NEVER stored: an account's balance and the monthly
// carry-forward are computed by the ledger (spec 3) from openingBalanceMinor
// plus the transactions, so nothing here can drift.
//
// Cascade behaviour:
//   user deleted          -> every Finance* row of the user (ON DELETE CASCADE).
//   FinanceCategory deleted -> its subcategories (parentId CASCADE), its
//                            budgets and its saved import mappings.
//   FinanceRecurringRule deleted -> its occurrences; the transactions it
//                            posted keep existing with recurringRuleId NULL.
//   FinanceImportBatch row deleted -> its transactions stay, importBatchId NULL.
//                            ("Undo import" deletes the transactions itself.)
//   FinanceTransaction deleted -> an occurrence's transactionId becomes NULL.
//   FinanceAccount deleted -> settings.defaultAccountId becomes NULL.
//
// Restrict (the delete fails with SQLSTATE 23001 restrict_violation — not
// 23503 — while anything references the row; the UI maps it to "Reassign or
// archive instead"):
//   FinanceAccount  <- FinanceTransaction.accountId / toAccountId,
//                      FinanceRecurringRule.accountId / toAccountId
//   FinanceCategory <- FinanceTransaction.categoryId / subcategoryId,
//                      FinanceRecurringRule.categoryId / subcategoryId
//   A parent category whose subcategory is referenced is restricted too.
//
// FinanceSettings is one row per user (unique userId). Create it idempotently:
//   INSERT ... ON CONFLICT ("userId") DO NOTHING
// Never take userId from the client; load it with getCurrentUserId().
//
// Kinds/types/modes/statuses are text guarded by CHECK constraints built from
// lib/finance/constants.ts, not Postgres enums. Adding a value needs a new
// migration that changes the CHECK.
//
// Rules that need a lookup are enforced in the mutation layer (spec 5 / 13),
// not here: category kind = transaction kind, subcategory belongs to category,
// only two category levels, child kind = parent kind, budgets on top-level
// expense categories only, openingDate not after the first transaction.
//
// Dates (occurredOn, openingDate, month columns) are the user's local calendar
// days carried as "YYYY-MM-DD" strings, so no timezone conversion shifts them.
// Month columns always hold the first of the month (CHECKed).
//
// Importing `user` from ./schema forms an import cycle (schema.ts re-exports
// this file). That is safe only while `user` is read lazily — inside
// `.references(() => ...)` and relation callbacks. Do not use `user` at module
// top level here; user-side relations live in schema.ts (userRelations).
// ---------------------------------------------------------------------------

// `"col" in ('a', 'b')` for a CHECK constraint. Values are compile-time
// constants, so inlining them as literals is safe (DDL cannot take parameters).
function inValues(column: AnyColumn, values: readonly string[]): SQL {
  const list = values.map((value) => `'${value.replace(/'/g, "''")}'`).join(", ");
  return sql`${column} in (${sql.raw(list)})`;
}

// `"col" is null or <condition>`, for optional columns.
function nullOr(column: AnyColumn, condition: SQL): SQL {
  return sql`(${column} is null or ${condition})`;
}

// A date column holding the first day of a month.
function firstOfMonth(column: AnyColumn): SQL {
  return sql`extract(day from ${column}) = 1`;
}

const MAX_AMOUNT = sql.raw(String(FINANCE_LIMITS.maxAmountMinor));

const createdAt = () => timestamp("createdAt", { mode: "date" }).notNull().defaultNow();

const updatedAt = () =>
  timestamp("updatedAt", { mode: "date" })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

const timestamps = () => ({ createdAt: createdAt(), updatedAt: updatedAt() });

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());

const ownerUserId = () =>
  text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

const amountMinor = () => bigint("amountMinor", { mode: "number" }).notNull();

// ---------------------------------------------------------------------------
// FinanceAccount — where money is held (Cash, Bank, …).
// Balance = openingBalanceMinor + transactions from openingDate on (spec 3).
// ---------------------------------------------------------------------------

export const financeAccounts = pgTable(
  "FinanceAccount",
  {
    id: id(),
    userId: ownerUserId(),
    name: text("name").notNull(),
    nameNormalized: text("nameNormalized").notNull(),
    nameEnc: text("nameEnc"),
    nameBlind: text("nameBlind"),
    type: text("type").notNull().default(DEFAULT_ACCOUNT_TYPE),
    // May be negative (an overdrawn card).
    openingBalanceMinor: bigint("openingBalanceMinor", { mode: "number" }).notNull().default(0),
    openingBalanceMinorEnc: text("openingBalanceMinorEnc"),
    // Null = from the account's first transaction.
    openingDate: date("openingDate", { mode: "string" }),
    icon: text("icon"),
    color: text("color"),
    sortOrder: integer("sortOrder").notNull().default(0),
    // Archived accounts keep counting in totals and history.
    archivedAt: timestamp("archivedAt", { mode: "date" }),
    ...timestamps(),
  },
  (table) => [
    unique("FinanceAccount_userId_nameNormalized_key").on(table.userId, table.nameNormalized),
    // Replaces the plaintext name uniqueness once names are encrypted (AND-SEC-04).
    unique("FinanceAccount_userId_nameBlind_key").on(table.userId, table.nameBlind),
    check("FinanceAccount_type_check", inValues(table.type, ACCOUNT_TYPE_VALUES)),
    check(
      "FinanceAccount_openingBalanceMinor_check",
      sql`abs(${table.openingBalanceMinor}) <= ${MAX_AMOUNT}`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// FinanceSettings — one per user; read by the setup gate (spec 2).
// ---------------------------------------------------------------------------

export const financeSettings = pgTable(
  "FinanceSettings",
  {
    id: id(),
    userId: ownerUserId(),
    defaultAccountId: text("defaultAccountId").references(() => financeAccounts.id, {
      onDelete: "set null",
    }),
    setupCompletedAt: timestamp("setupCompletedAt", { mode: "date" }),
    // Reserved: reports group by month in v1. 0 = Sunday … 6 = Saturday.
    weekStartsOn: smallint("weekStartsOn").notNull().default(1),
    ...timestamps(),
  },
  (table) => [
    // The unique constraint's index also serves userId lookups.
    unique("FinanceSettings_userId_key").on(table.userId),
    check("FinanceSettings_weekStartsOn_check", sql`${table.weekStartsOn} between 0 and 6`),
  ],
);

// ---------------------------------------------------------------------------
// FinanceCategory — per-user income/expense tree, two levels deep.
// parentId NULL = category; set = subcategory. The emoji goes in `icon`,
// never in `name`.
// ---------------------------------------------------------------------------

export const financeCategories = pgTable(
  "FinanceCategory",
  {
    id: id(),
    userId: ownerUserId(),
    kind: text("kind").notNull(),
    parentId: text("parentId"),
    name: text("name").notNull(),
    nameNormalized: text("nameNormalized").notNull(),
    icon: text("icon"),
    color: text("color"),
    sortOrder: integer("sortOrder").notNull().default(0),
    archivedAt: timestamp("archivedAt", { mode: "date" }),
    ...timestamps(),
  },
  (table) => [
    foreignKey({
      name: "FinanceCategory_parentId_FinanceCategory_id_fk",
      columns: [table.parentId],
      foreignColumns: [table.id],
    }).onDelete("cascade"),
    // coalesce so two top-level categories (parentId NULL) still collide.
    uniqueIndex("FinanceCategory_userId_kind_parentId_nameNormalized_key").on(
      table.userId,
      table.kind,
      sql`coalesce(${table.parentId}, '')`,
      table.nameNormalized,
    ),
    index("FinanceCategory_userId_kind_parentId_idx").on(table.userId, table.kind, table.parentId),
    index("FinanceCategory_parentId_idx").on(table.parentId),
    check("FinanceCategory_kind_check", inValues(table.kind, CATEGORY_KIND_VALUES)),
    check("FinanceCategory_parentId_check", sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`),
  ],
);

// ---------------------------------------------------------------------------
// FinanceImportBatch — import history, counts, errors and the undo handle.
// ---------------------------------------------------------------------------

export const financeImportBatches = pgTable(
  "FinanceImportBatch",
  {
    id: id(),
    userId: ownerUserId(),
    fileName: text("fileName").notNull(),
    fileNameEnc: text("fileNameEnc"),
    format: text("format").notNull(),
    // Default account, sheets, date range.
    options: jsonb("options").$type<Record<string, unknown>>().notNull().default({}),
    totalRows: integer("totalRows").notNull().default(0),
    insertedRows: integer("insertedRows").notNull().default(0),
    skippedRows: integer("skippedRows").notNull().default(0),
    duplicateRows: integer("duplicateRows").notNull().default(0),
    checkpointRows: integer("checkpointRows").notNull().default(0),
    adjustmentRows: integer("adjustmentRows").notNull().default(0),
    errorRows: integer("errorRows").notNull().default(0),
    status: text("status").notNull().default("completed"),
    errors: jsonb("errors").$type<unknown[]>().notNull().default([]),
    errorsEnc: text("errorsEnc"),
    createdAt: createdAt(),
    undoneAt: timestamp("undoneAt", { mode: "date" }),
  },
  (table) => [
    index("FinanceImportBatch_userId_createdAt_idx").on(table.userId, table.createdAt),
    check("FinanceImportBatch_format_check", inValues(table.format, IMPORT_FORMAT_VALUES)),
    check("FinanceImportBatch_status_check", inValues(table.status, IMPORT_STATUS_VALUES)),
    check(
      "FinanceImportBatch_counts_check",
      sql`${table.totalRows} >= 0 and ${table.insertedRows} >= 0 and ${table.skippedRows} >= 0
        and ${table.duplicateRows} >= 0 and ${table.checkpointRows} >= 0
        and ${table.adjustmentRows} >= 0 and ${table.errorRows} >= 0`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// FinanceRecurringRule — monthly template for income, expense or transfer.
// Same shape rules as FinanceTransaction (no adjustments).
// ---------------------------------------------------------------------------

export const financeRecurringRules = pgTable(
  "FinanceRecurringRule",
  {
    id: id(),
    userId: ownerUserId(),
    kind: text("kind").notNull(),
    accountId: text("accountId")
      .notNull()
      .references(() => financeAccounts.id, { onDelete: "restrict" }),
    toAccountId: text("toAccountId").references(() => financeAccounts.id, { onDelete: "restrict" }),
    categoryId: text("categoryId").references(() => financeCategories.id, { onDelete: "restrict" }),
    subcategoryId: text("subcategoryId").references(() => financeCategories.id, {
      onDelete: "restrict",
    }),
    amountMinor: amountMinor(),
    amountMinorEnc: text("amountMinorEnc"),
    description: text("description"),
    descriptionEnc: text("descriptionEnc"),
    // 29–31 clamp to the month's last day (spec 9).
    dayOfMonth: smallint("dayOfMonth").notNull(),
    startMonth: date("startMonth", { mode: "string" }).notNull(),
    endMonth: date("endMonth", { mode: "string" }),
    mode: text("mode").notNull().default(DEFAULT_RECURRING_MODE),
    pausedAt: timestamp("pausedAt", { mode: "date" }),
    ...timestamps(),
  },
  (table) => [
    index("FinanceRecurringRule_userId_idx").on(table.userId),
    check("FinanceRecurringRule_kind_check", inValues(table.kind, RECURRING_KIND_VALUES)),
    check("FinanceRecurringRule_mode_check", inValues(table.mode, RECURRING_MODE_VALUES)),
    check(
      "FinanceRecurringRule_transfer_check",
      sql`${table.kind} <> 'transfer' or (${table.toAccountId} is not null and ${table.toAccountId} <> ${table.accountId})`,
    ),
    check(
      "FinanceRecurringRule_toAccount_check",
      sql`${table.kind} = 'transfer' or ${table.toAccountId} is null`,
    ),
    check(
      "FinanceRecurringRule_category_required_check",
      sql`${table.kind} not in ('income', 'expense') or ${table.categoryId} is not null`,
    ),
    check(
      "FinanceRecurringRule_category_forbidden_check",
      sql`${table.kind} <> 'transfer' or (${table.categoryId} is null and ${table.subcategoryId} is null)`,
    ),
    check(
      "FinanceRecurringRule_amountMinor_check",
      sql`${table.amountMinor} > 0 and ${table.amountMinor} <= ${MAX_AMOUNT}`,
    ),
    check("FinanceRecurringRule_dayOfMonth_check", sql`${table.dayOfMonth} between 1 and 31`),
    check(
      "FinanceRecurringRule_months_check",
      sql`${firstOfMonth(table.startMonth)}
        and ${nullOr(table.endMonth, sql`${firstOfMonth(table.endMonth)} and ${table.endMonth} >= ${table.startMonth}`)}`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// FinanceTransaction — every money movement.
//
//   kind        accountId    toAccountId     categoryId          amountMinor  effect
//   income      required     null            required (income)   > 0          + account
//   expense     required     null            required (expense)  > 0          − account
//   transfer    required     required, ≠ from null               > 0          − from, + to
//   adjustment  required     null            null                ≠ 0 signed   ± account
//
// No uniqueness on content: two identical ₹50 snacks on one day are legitimate.
// ---------------------------------------------------------------------------

export const financeTransactions = pgTable(
  "FinanceTransaction",
  {
    id: id(),
    userId: ownerUserId(),
    kind: text("kind").notNull(),
    accountId: text("accountId")
      .notNull()
      .references(() => financeAccounts.id, { onDelete: "restrict" }),
    toAccountId: text("toAccountId").references(() => financeAccounts.id, { onDelete: "restrict" }),
    categoryId: text("categoryId").references(() => financeCategories.id, { onDelete: "restrict" }),
    subcategoryId: text("subcategoryId").references(() => financeCategories.id, {
      onDelete: "restrict",
    }),
    amountMinor: amountMinor(),
    amountMinorEnc: text("amountMinorEnc"),
    // The user's local calendar date.
    occurredOn: date("occurredOn", { mode: "string" }).notNull(),
    // Optional time of day (e.g. from Money Manager); only orders rows within a day.
    occurredAt: timestamp("occurredAt", { mode: "date", withTimezone: true }),
    description: text("description"),
    descriptionEnc: text("descriptionEnc"),
    recurringRuleId: text("recurringRuleId").references(() => financeRecurringRules.id, {
      onDelete: "set null",
    }),
    importBatchId: text("importBatchId").references(() => financeImportBatches.id, {
      onDelete: "set null",
    }),
    importFingerprint: text("importFingerprint"),
    importFingerprintBlind: text("importFingerprintBlind"),
    ...timestamps(),
  },
  (table) => [
    // Month lists and the ledger.
    index("FinanceTransaction_userId_occurredOn_idx").on(table.userId, table.occurredOn),
    // Per-account ledger.
    index("FinanceTransaction_userId_accountId_occurredOn_idx").on(
      table.userId,
      table.accountId,
      table.occurredOn,
    ),
    // Transfer-in side of the per-account ledger.
    index("FinanceTransaction_userId_toAccountId_occurredOn_idx")
      .on(table.userId, table.toAccountId, table.occurredOn)
      .where(sql`${table.toAccountId} is not null`),
    // Budgets and reports.
    index("FinanceTransaction_userId_categoryId_occurredOn_idx").on(
      table.userId,
      table.categoryId,
      table.occurredOn,
    ),
    // Restrict checks on subcategory delete.
    index("FinanceTransaction_subcategoryId_idx")
      .on(table.subcategoryId)
      .where(sql`${table.subcategoryId} is not null`),
    // Undo import.
    index("FinanceTransaction_importBatchId_idx").on(table.importBatchId),
    // Re-import detection.
    index("FinanceTransaction_userId_importFingerprintBlind_idx")
      .on(table.userId, table.importFingerprintBlind)
      .where(sql`${table.importFingerprintBlind} is not null`),
    index("FinanceTransaction_userId_importFingerprint_idx")
      .on(table.userId, table.importFingerprint)
      .where(sql`${table.importFingerprint} is not null`),
    index("FinanceTransaction_recurringRuleId_idx")
      .on(table.recurringRuleId)
      .where(sql`${table.recurringRuleId} is not null`),
    check("FinanceTransaction_kind_check", inValues(table.kind, TRANSACTION_KIND_VALUES)),
    check(
      "FinanceTransaction_transfer_check",
      sql`${table.kind} <> 'transfer' or (${table.toAccountId} is not null and ${table.toAccountId} <> ${table.accountId})`,
    ),
    check(
      "FinanceTransaction_toAccount_check",
      sql`${table.kind} = 'transfer' or ${table.toAccountId} is null`,
    ),
    check(
      "FinanceTransaction_category_required_check",
      sql`${table.kind} not in ('income', 'expense') or ${table.categoryId} is not null`,
    ),
    check(
      "FinanceTransaction_category_forbidden_check",
      sql`${table.kind} not in ('transfer', 'adjustment') or (${table.categoryId} is null and ${table.subcategoryId} is null)`,
    ),
    check(
      "FinanceTransaction_amount_positive_check",
      sql`${table.kind} = 'adjustment' or ${table.amountMinor} > 0`,
    ),
    check(
      "FinanceTransaction_adjustment_nonzero_check",
      sql`${table.kind} <> 'adjustment' or ${table.amountMinor} <> 0`,
    ),
    check("FinanceTransaction_amount_max_check", sql`abs(${table.amountMinor}) <= ${MAX_AMOUNT}`),
  ],
);

// ---------------------------------------------------------------------------
// FinanceRecurringOccurrence — one row per (rule, month): posted or skipped.
// The (ruleId, month) uniqueness is what makes generation idempotent.
// ---------------------------------------------------------------------------

export const financeRecurringOccurrences = pgTable(
  "FinanceRecurringOccurrence",
  {
    id: id(),
    userId: ownerUserId(),
    ruleId: text("ruleId")
      .notNull()
      .references(() => financeRecurringRules.id, { onDelete: "cascade" }),
    month: date("month", { mode: "string" }).notNull(),
    status: text("status").notNull(),
    transactionId: text("transactionId").references(() => financeTransactions.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    unique("FinanceRecurringOccurrence_ruleId_month_key").on(table.ruleId, table.month),
    index("FinanceRecurringOccurrence_userId_month_idx").on(table.userId, table.month),
    index("FinanceRecurringOccurrence_transactionId_idx")
      .on(table.transactionId)
      .where(sql`${table.transactionId} is not null`),
    check(
      "FinanceRecurringOccurrence_status_check",
      inValues(table.status, RECURRING_OCCURRENCE_STATUS_VALUES),
    ),
    check("FinanceRecurringOccurrence_month_check", firstOfMonth(table.month)),
  ],
);

// ---------------------------------------------------------------------------
// FinanceBudget — monthly budget per top-level expense category.
// month NULL = default for every month; first-of-month = that month's override.
// ---------------------------------------------------------------------------

export const financeBudgets = pgTable(
  "FinanceBudget",
  {
    id: id(),
    userId: ownerUserId(),
    categoryId: text("categoryId")
      .notNull()
      .references(() => financeCategories.id, { onDelete: "cascade" }),
    month: date("month", { mode: "string" }),
    amountMinor: amountMinor(),
    amountMinorEnc: text("amountMinorEnc"),
    ...timestamps(),
  },
  (table) => [
    // coalesce so two defaults (month NULL) still collide.
    uniqueIndex("FinanceBudget_userId_categoryId_month_key").on(
      table.userId,
      table.categoryId,
      sql`coalesce(${table.month}, '0001-01-01'::date)`,
    ),
    index("FinanceBudget_categoryId_idx").on(table.categoryId),
    check(
      "FinanceBudget_amountMinor_check",
      sql`${table.amountMinor} > 0 and ${table.amountMinor} <= ${MAX_AMOUNT}`,
    ),
    check("FinanceBudget_month_check", nullOr(table.month, firstOfMonth(table.month))),
  ],
);

// ---------------------------------------------------------------------------
// FinanceCategoryMapping — saved "source category → my category" choices,
// reused by the next import (spec 12). Source keys use normalizeFinanceName.
// ---------------------------------------------------------------------------

export const financeCategoryMappings = pgTable(
  "FinanceCategoryMapping",
  {
    id: id(),
    userId: ownerUserId(),
    kind: text("kind").notNull(),
    sourceCategoryNormalized: text("sourceCategoryNormalized").notNull(),
    sourceSubcategoryNormalized: text("sourceSubcategoryNormalized").notNull().default(""),
    categoryId: text("categoryId")
      .notNull()
      .references(() => financeCategories.id, { onDelete: "cascade" }),
    subcategoryId: text("subcategoryId").references(() => financeCategories.id, {
      onDelete: "set null",
    }),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique("FinanceCategoryMapping_userId_kind_source_key").on(
      table.userId,
      table.kind,
      table.sourceCategoryNormalized,
      table.sourceSubcategoryNormalized,
    ),
    index("FinanceCategoryMapping_categoryId_idx").on(table.categoryId),
    index("FinanceCategoryMapping_subcategoryId_idx")
      .on(table.subcategoryId)
      .where(sql`${table.subcategoryId} is not null`),
    check("FinanceCategoryMapping_kind_check", inValues(table.kind, CATEGORY_KIND_VALUES)),
  ],
);

// ---------------------------------------------------------------------------
// Relations (user-side relations live in schema.ts → userRelations).
// Tables with two FKs to the same table name each side with relationName.
// ---------------------------------------------------------------------------

export const financeAccountsRelations = relations(financeAccounts, ({ one, many }) => ({
  user: one(user, {
    fields: [financeAccounts.userId],
    references: [user.id],
  }),
  transactions: many(financeTransactions, { relationName: "transactionAccount" }),
  incomingTransfers: many(financeTransactions, { relationName: "transactionToAccount" }),
}));

export const financeSettingsRelations = relations(financeSettings, ({ one }) => ({
  user: one(user, {
    fields: [financeSettings.userId],
    references: [user.id],
  }),
  defaultAccount: one(financeAccounts, {
    fields: [financeSettings.defaultAccountId],
    references: [financeAccounts.id],
  }),
}));

export const financeCategoriesRelations = relations(financeCategories, ({ one, many }) => ({
  user: one(user, {
    fields: [financeCategories.userId],
    references: [user.id],
  }),
  parent: one(financeCategories, {
    fields: [financeCategories.parentId],
    references: [financeCategories.id],
    relationName: "categoryParent",
  }),
  children: many(financeCategories, { relationName: "categoryParent" }),
  transactions: many(financeTransactions, { relationName: "transactionCategory" }),
  subcategoryTransactions: many(financeTransactions, { relationName: "transactionSubcategory" }),
  budgets: many(financeBudgets),
}));

export const financeTransactionsRelations = relations(financeTransactions, ({ one }) => ({
  user: one(user, {
    fields: [financeTransactions.userId],
    references: [user.id],
  }),
  account: one(financeAccounts, {
    fields: [financeTransactions.accountId],
    references: [financeAccounts.id],
    relationName: "transactionAccount",
  }),
  toAccount: one(financeAccounts, {
    fields: [financeTransactions.toAccountId],
    references: [financeAccounts.id],
    relationName: "transactionToAccount",
  }),
  category: one(financeCategories, {
    fields: [financeTransactions.categoryId],
    references: [financeCategories.id],
    relationName: "transactionCategory",
  }),
  subcategory: one(financeCategories, {
    fields: [financeTransactions.subcategoryId],
    references: [financeCategories.id],
    relationName: "transactionSubcategory",
  }),
  recurringRule: one(financeRecurringRules, {
    fields: [financeTransactions.recurringRuleId],
    references: [financeRecurringRules.id],
  }),
  importBatch: one(financeImportBatches, {
    fields: [financeTransactions.importBatchId],
    references: [financeImportBatches.id],
  }),
}));

export const financeBudgetsRelations = relations(financeBudgets, ({ one }) => ({
  user: one(user, {
    fields: [financeBudgets.userId],
    references: [user.id],
  }),
  category: one(financeCategories, {
    fields: [financeBudgets.categoryId],
    references: [financeCategories.id],
  }),
}));

export const financeRecurringRulesRelations = relations(financeRecurringRules, ({ one, many }) => ({
  user: one(user, {
    fields: [financeRecurringRules.userId],
    references: [user.id],
  }),
  account: one(financeAccounts, {
    fields: [financeRecurringRules.accountId],
    references: [financeAccounts.id],
    relationName: "recurringAccount",
  }),
  toAccount: one(financeAccounts, {
    fields: [financeRecurringRules.toAccountId],
    references: [financeAccounts.id],
    relationName: "recurringToAccount",
  }),
  category: one(financeCategories, {
    fields: [financeRecurringRules.categoryId],
    references: [financeCategories.id],
    relationName: "recurringCategory",
  }),
  subcategory: one(financeCategories, {
    fields: [financeRecurringRules.subcategoryId],
    references: [financeCategories.id],
    relationName: "recurringSubcategory",
  }),
  occurrences: many(financeRecurringOccurrences),
  transactions: many(financeTransactions),
}));

export const financeRecurringOccurrencesRelations = relations(
  financeRecurringOccurrences,
  ({ one }) => ({
    user: one(user, {
      fields: [financeRecurringOccurrences.userId],
      references: [user.id],
    }),
    rule: one(financeRecurringRules, {
      fields: [financeRecurringOccurrences.ruleId],
      references: [financeRecurringRules.id],
    }),
    transaction: one(financeTransactions, {
      fields: [financeRecurringOccurrences.transactionId],
      references: [financeTransactions.id],
    }),
  }),
);

export const financeImportBatchesRelations = relations(financeImportBatches, ({ one, many }) => ({
  user: one(user, {
    fields: [financeImportBatches.userId],
    references: [user.id],
  }),
  transactions: many(financeTransactions),
}));

export const financeCategoryMappingsRelations = relations(financeCategoryMappings, ({ one }) => ({
  user: one(user, {
    fields: [financeCategoryMappings.userId],
    references: [user.id],
  }),
  category: one(financeCategories, {
    fields: [financeCategoryMappings.categoryId],
    references: [financeCategories.id],
    relationName: "mappingCategory",
  }),
  subcategory: one(financeCategories, {
    fields: [financeCategoryMappings.subcategoryId],
    references: [financeCategories.id],
    relationName: "mappingSubcategory",
  }),
}));
