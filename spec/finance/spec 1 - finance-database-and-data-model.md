---
spec: "Finance Database & Data Model"
slug: finance-database-and-data-model
module: finance
status: draft
branch: feat/finance-tracker
order: 1
depends_on: []
---

# Spec: Finance Database & Data Model

<!-- gh-links -->
> **GitHub:** [Finance Spec 1 · Finance Database & Data Model (#97)](https://github.com/Rajnish-J/Task-Tracker/issues/97) · map: [Finance Tracker: wayfinder map (#82)](https://github.com/Rajnish-J/Task-Tracker/issues/82)

> **Why this spec comes first:** every finance page, server action, the ledger and the import read or write these tables. The schema, its constraints and the migration must land before anything else in the module.

## 1. Context & goals

The finance tracker is a **personal-only** module, like health. Every row is owned by exactly one `user.id` and is deleted with the account (`ON DELETE CASCADE`).

Goals:

- Money is exact: integer **paise** (`bigint`, mode `number`). No floats anywhere.
- Accounts (Cash, Bank, …) with an optional opening balance.
- One transaction table covering income, expense, transfer and adjustment, with database checks that each kind is well-formed.
- A user-owned category tree, two levels deep: category › subcategory.
- Budgets, recurring rules and import batches as first-class tables.
- **The carry-forward is never stored.** It is computed from these tables (spec 3), so nothing here holds a "balance" column that could drift.

## 2. Architecture placement

```
lib/finance/constants.ts            value arrays, labels, limits
lib/db/finance-schema.ts            Drizzle tables, relations, indexes, checks
lib/db/schema.ts                    export * from "@/lib/db/finance-schema"
drizzle/0010_finance_module.sql     generated migration (expression/partial indexes via Drizzle)
scripts/apply-finance-schema.mjs    idempotent apply (pattern: scripts/apply-health-schema.mjs)
scripts/verify-finance-schema.ts    constraint/cascade checks (pattern: scripts/verify-health-schema.ts)
lib/finance/default-categories.ts   default category seed used by setup (spec 11) and import (spec 12)
lib/finance/text.ts                 normalizeFinanceName() for every nameNormalized key
```

## 3. Schema at a glance

| Table | Purpose |
|---|---|
| `FinanceSettings` | 1 per user: setup completion, default account, preferences |
| `FinanceAccount` | Cash / Bank / Wallet / Card; opening balance + opening date |
| `FinanceCategory` | Income or expense categories; `parentId` set = subcategory |
| `FinanceTransaction` | income · expense · transfer · adjustment |
| `FinanceBudget` | Monthly budget per expense category: default + month overrides |
| `FinanceRecurringRule` | Monthly recurring template |
| `FinanceRecurringOccurrence` | One row per (rule, month): posted or skipped |
| `FinanceImportBatch` | Import history, counts, errors, undo handle |
| `FinanceCategoryMapping` | Saved source → category mapping, reused by imports |

## 4. Sub-issues

### FT-DB-01 · Finance enums and shared constants

- **Spec:** Finance Database & Data Model
- **Sub-issue:** Finance enums and shared constants
- **Issue:** [#110](https://github.com/Rajnish-J/Task-Tracker/issues/110)
- **Type:** Backend
- **Priority:** P0
- **Depends on:** none

**Description**

One source of truth for value sets and limits, shared by the schema, the Zod schemas and the UI, following `lib/health/constants.ts`.

**Tasks**

- [x] Create `lib/finance/constants.ts` with:
  - `TRANSACTION_KIND_VALUES = ["income", "expense", "transfer", "adjustment"] as const`
  - `CATEGORY_KIND_VALUES = ["income", "expense"] as const`
  - `ACCOUNT_TYPE_VALUES = ["bank", "cash", "wallet", "card", "other"] as const`
  - `RECURRING_MODE_VALUES = ["confirm", "auto"] as const`
  - `RECURRING_OCCURRENCE_STATUS_VALUES = ["posted", "skipped"] as const`
  - `IMPORT_FORMAT_VALUES = ["monthly_sheets", "money_manager"] as const`
  - `IMPORT_STATUS_VALUES = ["completed", "failed", "undone"] as const`
  - `REPORT_RANGE_VALUES = ["3m", "6m", "12m", "ytd", "all"] as const`
  - Labels for each value (`TRANSACTION_KIND_LABELS`, `ACCOUNT_TYPE_LABELS`, …).
  - `FINANCE_LIMITS`:
    - `maxAmountMinor = 1_00_00_000_00` (₹1 crore)
    - `minAmountMinor = 1`
    - `maxDescription = 200`
    - `maxNameLength = 60`
    - `maxYearsBack = 10`
    - `importMaxRows = 20_000`
    - `importMaxBytes = 5 * 1024 * 1024`
  - `DEFAULT_CURRENCY = "INR"`.
- [x] Export types derived from the arrays (`type TransactionKind = (typeof TRANSACTION_KIND_VALUES)[number]`).
- [x] Keep icons out of this file; icons live in `lib/finance/nav.ts` (spec 2).

**Acceptance criteria**

- [ ] `finance-schema.ts` (done) and `lib/finance/schemas.ts` import these arrays instead of re-declaring values. ⏳ `schemas.ts` arrives with spec 5 / 13; tracked in ISSUES.md.
- [ ] No UI file hard-codes a raw kind string such as `"expense"`. ⏳ No finance UI yet; check from spec 2 onward; tracked in ISSUES.md.
- [x] `tsc --noEmit` passes.

**Validation / edge cases**

- Kinds are stored as `text` with a check constraint, not as a Postgres enum, so adding a value is a check change rather than an enum migration (same choice as health's food category).

---

### FT-DB-02 · FinanceAccount and FinanceSettings tables

- **Spec:** Finance Database & Data Model
- **Sub-issue:** FinanceAccount and FinanceSettings tables
- **Issue:** [#111](https://github.com/Rajnish-J/Task-Tracker/issues/111)
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** FT-DB-01 ([#110](https://github.com/Rajnish-J/Task-Tracker/issues/110))

**Description**

Accounts hold money. Each account's balance is always derived by the ledger (spec 3): `openingBalanceMinor` + transactions from `openingDate` onward. Settings is a one-row-per-user table that the setup gate (spec 2) reads.

**Tasks**

- [x] `financeAccounts` (`"FinanceAccount"`):
  - `id` text PK
  - `userId` FK cascade
  - `name` text NOT NULL, `nameNormalized` text NOT NULL
  - `type` text NOT NULL default `"bank"`
  - `openingBalanceMinor` bigint NOT NULL default 0. May be negative, e.g. an overdrawn card.
  - `openingDate` date nullable. Null means "from the account's first transaction".
  - `icon` text nullable (emoji), `color` text nullable
  - `sortOrder` integer NOT NULL default 0
  - `archivedAt` timestamp nullable
  - `createdAt`, `updatedAt`
  - unique `(userId, nameNormalized)`
- [x] `financeSettings` (`"FinanceSettings"`):
  - `id`, `userId` UNIQUE FK cascade
  - `defaultAccountId` text nullable FK `FinanceAccount.id` ON DELETE SET NULL
  - `setupCompletedAt` timestamp nullable
  - `weekStartsOn` smallint default 1. Reserved: reports group by month in v1.
  - `createdAt`, `updatedAt`
- [x] Relations: `user` → accounts / settings; settings → default account.

**Acceptance criteria**

- [x] Two accounts of one user can't share a name (case-insensitive). Two users can.
- [x] Settings creation is idempotent (`INSERT … ON CONFLICT ("userId") DO NOTHING`).
- [x] Deleting a user removes their accounts and settings.

**Validation / edge cases**

- Archiving an account never deletes it. Its transactions keep counting in totals and history.
- An `openingDate` after the account's earliest transaction is rejected by a business rule (spec 13), not by the DB.

---

### FT-DB-03 · FinanceCategory table and default category seed

- **Spec:** Finance Database & Data Model
- **Sub-issue:** FinanceCategory table and default category seed
- **Issue:** [#112](https://github.com/Rajnish-J/Task-Tracker/issues/112)
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** FT-DB-01 ([#110](https://github.com/Rajnish-J/Task-Tracker/issues/110))

**Description**

Categories are per user, so they are fully editable. A subcategory is a category with `parentId` set. The default set is copied into the user's rows at setup (spec 11) or on first import (spec 12). It is never a shared global table.

**Tasks**

- [x] `financeCategories` (`"FinanceCategory"`):
  - `id`, `userId` FK cascade
  - `kind` text NOT NULL (`income` | `expense`)
  - `parentId` text nullable FK `FinanceCategory.id` ON DELETE CASCADE
  - `name` text NOT NULL, `nameNormalized` text NOT NULL
  - `icon` text nullable (emoji), `color` text nullable
  - `sortOrder` integer NOT NULL default 0
  - `archivedAt` timestamp nullable
  - `createdAt`, `updatedAt`
  - unique index `(userId, kind, coalesce(parentId, ''), nameNormalized)`, in raw SQL in the migration
- [x] Only two levels: a subcategory's parent must have `parentId IS NULL`. This is enforced by a business rule plus a trigger-free check in the mutation layer (spec 13).
- [x] The child's `kind` must equal its parent's `kind` (mutation layer).
- [x] `lib/finance/default-categories.ts` holds the proposed clean set. ⚑ pending: Review the proposed category mapping ([#93](https://github.com/Rajnish-J/Task-Tracker/issues/93)):

  | Kind | Category (icon) | Subcategories |
  |---|---|---|
  | expense | Food & Dining 🍜 | Snacks, Breakfast, Lunch, Dinner, Eating out, Beverages |
  | expense | Groceries & Household 🪑 | Kitchen, Toiletries, Appliances, Stationery, Home needs |
  | expense | Transport 🚖 | Metro, Bus, Train, Taxi / Auto |
  | expense | Fitness 🏋️ | Gym fee, Diet, Accessories |
  | expense | Health 🧘 | Medicine, Hospital, General |
  | expense | Bills & Subscriptions 🧾 | Mobile recharge, Wi-Fi, Electricity, Spotify, Hotstar, Other bills |
  | expense | Apparel 🧥 | Clothing, Shoes, Fashion, Laundry |
  | expense | Personal Care 💄 | Haircut, Makeup, Accessories |
  | expense | Social Life 👬 | Friends, Outings |
  | expense | Travel ✈️ | Travel, Food, Gifts, Accessories, Expenses |
  | expense | Electronics & Accessories 🖱️ | — |
  | expense | Office 🏢 | Celebrations |
  | expense | Education 📙 | Academy, Schooling |
  | expense | Gifts 🎁 | — |
  | expense | Other 📦 | — |
  | income | Salary 💰 | — |
  | income | Bonus 🏅 | Variable pay, Gift vouchers |
  | income | Allowance & Reimbursement 🤑 | — |
  | income | Petty cash 💵 | — |
  | income | Refunds & Shares 🔁 | — |
  | income | Other income ➕ | — |

- [x] `seedDefaultCategories(tx, userId)`: idempotent upsert on the unique index; returns a name → id map.

**Acceptance criteria**

- [x] The same name may exist once as income and once as expense ("Other").
- [x] Deleting a parent category removes its subcategories. Transactions must have been reassigned first: delete is blocked while anything references it (FT-DB-04 uses `ON DELETE RESTRICT`).
- [x] Running the seed twice creates no duplicates.

**Validation / edge cases**

- `nameNormalized` = lowercase, trimmed, emoji stripped, whitespace collapsed. This makes "🍜 Food" and "food" the same key for the import matcher (spec 12).
- The emoji goes in `icon`, never in `name`.

---

### FT-DB-04 · FinanceTransaction table with kind rules

- **Spec:** Finance Database & Data Model
- **Sub-issue:** FinanceTransaction table with kind rules
- **Issue:** [#113](https://github.com/Rajnish-J/Task-Tracker/issues/113)
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** FT-DB-02 ([#111](https://github.com/Rajnish-J/Task-Tracker/issues/111)), FT-DB-03 ([#112](https://github.com/Rajnish-J/Task-Tracker/issues/112))

**Description**

A single table for all money movement. Its signed effect on balances is defined in spec 3:

| kind | accountId | toAccountId | categoryId | amountMinor | Effect |
|---|---|---|---|---|---|
| income | required | null | required (income) | > 0 | + account |
| expense | required | null | required (expense) | > 0 | − account |
| transfer | required (from) | required, ≠ from | null | > 0 | − from, + to |
| adjustment | required | null | null | ≠ 0, signed | ± account |

**Tasks**

- [x] `financeTransactions` (`"FinanceTransaction"`):
  - `id`, `userId` FK cascade
  - `kind` text NOT NULL
  - `accountId` text NOT NULL FK `FinanceAccount.id` ON DELETE RESTRICT
  - `toAccountId` text nullable FK `FinanceAccount.id` ON DELETE RESTRICT
  - `categoryId` text nullable FK `FinanceCategory.id` ON DELETE RESTRICT
  - `subcategoryId` text nullable FK `FinanceCategory.id` ON DELETE RESTRICT
  - `amountMinor` bigint NOT NULL
  - `occurredOn` date NOT NULL
  - `occurredAt` timestamp with time zone nullable (time of day, e.g. from Money Manager)
  - `description` text nullable
  - `recurringRuleId` text nullable FK ON DELETE SET NULL
  - `importBatchId` text nullable FK `FinanceImportBatch.id` ON DELETE SET NULL
  - `importFingerprint` text nullable
  - `createdAt`, `updatedAt`
- [x] Checks:
  - `kind IN (…)`
  - `kind <> 'transfer' OR (toAccountId IS NOT NULL AND toAccountId <> accountId)`
  - `kind = 'transfer' OR toAccountId IS NULL`
  - `kind NOT IN ('income','expense') OR categoryId IS NOT NULL`
  - `kind NOT IN ('transfer','adjustment') OR (categoryId IS NULL AND subcategoryId IS NULL)`
  - `kind = 'adjustment' OR amountMinor > 0`
  - `kind <> 'adjustment' OR amountMinor <> 0`
  - `abs(amountMinor) <= 1000000000` (`FINANCE_LIMITS.maxAmountMinor`: ₹1 crore = 10⁹ paise)
- [x] Category kind = transaction kind and subcategory-belongs-to-category are enforced in the mutation layer (spec 5 / 13), because they need a lookup.

**Acceptance criteria**

- [x] Inserting a transfer from an account to itself fails at the DB.
- [x] Inserting an expense without a category fails at the DB.
- [x] Deleting an account or category that has transactions fails with a recognisable FK error (SQLSTATE `23001` restrict_violation, not `23503`), which the UI maps to "Reassign or archive instead" (spec 7 / 11).

**Validation / edge cases**

- `occurredOn` is the user's local calendar date. `occurredAt` is optional and only used for ordering within a day.
- No unique constraint on content: two identical ₹50 snacks on one day are legitimate.

---

### FT-DB-05 · Budgets, recurring rules, import batches and category mappings

- **Spec:** Finance Database & Data Model
- **Sub-issue:** Budgets, recurring rules, import batches and category mappings
- **Issue:** [#114](https://github.com/Rajnish-J/Task-Tracker/issues/114)
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** FT-DB-03 ([#112](https://github.com/Rajnish-J/Task-Tracker/issues/112)), FT-DB-04 ([#113](https://github.com/Rajnish-J/Task-Tracker/issues/113))

**Description**

The supporting tables for specs 8, 9 and 12.

**Tasks**

- [x] `financeBudgets` (`"FinanceBudget"`):
  - `id`, `userId` FK cascade
  - `categoryId` FK cascade (expense, top-level only)
  - `month` date nullable: null = default for every month; first-of-month date = override for that month
  - `amountMinor` bigint NOT NULL, check `> 0`
  - `createdAt`, `updatedAt`
  - unique index `(userId, categoryId, coalesce(month, '0001-01-01'))`
- [x] `financeRecurringRules` (`"FinanceRecurringRule"`):
  - `id`, `userId` FK cascade
  - `kind` (income | expense | transfer)
  - `accountId`, `toAccountId`, `categoryId`, `subcategoryId` (same kind rules as transactions)
  - `amountMinor` bigint `> 0`
  - `description`
  - `dayOfMonth` smallint 1–31. 29–31 clamp to the month's last day.
  - `startMonth` date NOT NULL, `endMonth` date nullable
  - `mode` text NOT NULL default `"confirm"`
  - `pausedAt` timestamp nullable
  - `createdAt`, `updatedAt`
- [x] `financeRecurringOccurrences` (`"FinanceRecurringOccurrence"`):
  - `id`, `userId` FK cascade
  - `ruleId` FK cascade
  - `month` date NOT NULL
  - `status` text (posted | skipped)
  - `transactionId` FK ON DELETE SET NULL
  - `createdAt`
  - unique `(ruleId, month)`. This uniqueness is what makes generation idempotent.
- [x] `financeImportBatches` (`"FinanceImportBatch"`):
  - `id`, `userId` FK cascade
  - `fileName`, `format`
  - `options` jsonb (default account, sheets, date range)
  - `totalRows`, `insertedRows`, `skippedRows`, `duplicateRows`, `checkpointRows`, `adjustmentRows`, `errorRows` integer
  - `status`, `errors` jsonb
  - `createdAt`, `undoneAt`
- [x] `financeCategoryMappings` (`"FinanceCategoryMapping"`):
  - `id`, `userId` FK cascade
  - `kind`
  - `sourceCategoryNormalized` text NOT NULL, `sourceSubcategoryNormalized` text NOT NULL default `''`
  - `categoryId` FK cascade, `subcategoryId` FK SET NULL
  - `updatedAt`
  - unique `(userId, kind, sourceCategoryNormalized, sourceSubcategoryNormalized)`

**Acceptance criteria**

- [x] A budget default and a month override can coexist for one category, but two defaults can't.
- [x] The same rule can't produce two occurrences for one month.
- [x] Deleting an import batch row (as opposed to "undo import") leaves its transactions, with `importBatchId` set to null.

**Validation / edge cases**

- Budgets apply to top-level expense categories only in v1. Subcategory budgets are out of scope.
- `month` values are always the first of the month; Zod normalises `YYYY-MM` to `YYYY-MM-01`.

---

### FT-DB-06 · Indexes, constraints and relation wiring

- **Spec:** Finance Database & Data Model
- **Sub-issue:** Indexes, constraints and relation wiring
- **Issue:** [#115](https://github.com/Rajnish-J/Task-Tracker/issues/115)
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** FT-DB-02 ([#111](https://github.com/Rajnish-J/Task-Tracker/issues/111)), FT-DB-03 ([#112](https://github.com/Rajnish-J/Task-Tracker/issues/112)), FT-DB-04 ([#113](https://github.com/Rajnish-J/Task-Tracker/issues/113)), FT-DB-05 ([#114](https://github.com/Rajnish-J/Task-Tracker/issues/114))

**Description**

Indexes for the queries in specs 3–12, plus relations so `db.query.*` can traverse everything.

**Tasks**

- [x] Indexes:
  - `FinanceTransaction (userId, occurredOn)`: month lists, ledger
  - `FinanceTransaction (userId, accountId, occurredOn)`: per-account ledger
  - `FinanceTransaction (userId, toAccountId, occurredOn) WHERE toAccountId IS NOT NULL`: transfer-in side
  - `FinanceTransaction (userId, categoryId, occurredOn)`: budgets, reports
  - `FinanceTransaction (importBatchId)`: undo import
  - `FinanceTransaction (userId, importFingerprint) WHERE importFingerprint IS NOT NULL`: re-import detection
  - `FinanceCategory (userId, kind, parentId)`
  - `FinanceImportBatch (userId, createdAt)`
- [x] Relations:
  - user ← settings / accounts / categories / transactions / budgets / rules / batches / mappings
  - category ↔ parent / children
  - transaction → account, toAccount, category, subcategory, rule, batch
  - rule ↔ occurrences
- [x] Re-export from `lib/db/schema.ts`.
- [x] Write a header comment in `finance-schema.ts` documenting cascade vs restrict behaviour.

**Acceptance criteria**

- [x] `EXPLAIN` of a 12-month per-account aggregate uses `(userId, accountId, occurredOn)`.
- [x] `db.query.financeTransactions.findMany({ with: { category: true, account: true } })` works.
- [x] Deleting a user leaves no finance rows behind.

**Validation / edge cases**

- Index names follow the existing `"Table_col_idx"` style.

---

### FT-DB-07 · Migration, apply script and verification

- **Spec:** Finance Database & Data Model
- **Sub-issue:** Migration, apply script and verification
- **Issue:** [#116](https://github.com/Rajnish-J/Task-Tracker/issues/116)
- **Type:** Backend / DB / DevOps
- **Priority:** P0
- **Depends on:** FT-DB-06 ([#115](https://github.com/Rajnish-J/Task-Tracker/issues/115))

**Description**

Ship the schema as a repeatable, additive migration, with a verification script modelled on `scripts/verify-health-schema.ts`.

**Tasks**

- [x] `npm run db:generate` → `drizzle/0010_finance_module.sql` (0008/0009 were taken by health). The partial and expression indexes are declared in Drizzle, so nothing is hand-added.
- [x] `scripts/apply-finance-schema.mjs`: idempotent, statement by statement (copy `scripts/apply-health-schema.mjs`).
- [x] `scripts/verify-finance-schema.ts`. Inside a temporary user that is always deleted, it checks:
  - every check constraint rejects a bad row;
  - FK restrict on accounts / categories;
  - cascade on user delete;
  - budget / occurrence uniqueness;
  - relational queries.
- [x] `package.json` scripts:
  - `db:finance` → `node --env-file=.env scripts/apply-finance-schema.mjs`
  - `db:finance:verify` → `tsx --env-file=.env scripts/verify-finance-schema.ts`
- [x] Document the commands and rollback below.

**Acceptance criteria**

- [x] `drizzle/meta/_journal.json` contains entry `0010`.
- [x] Running the apply script twice succeeds.
- [x] `db:finance:verify` passes on the dev DB, and the existing table row counts are unchanged.

**Validation / edge cases**

- Additive only: no existing table is altered.
- Rollback order:

  ```sql
  DROP TABLE IF EXISTS "FinanceRecurringOccurrence", "FinanceTransaction", "FinanceRecurringRule", "FinanceBudget", "FinanceCategoryMapping", "FinanceImportBatch", "FinanceSettings", "FinanceCategory", "FinanceAccount";
  ```

## 5. Out of scope

- Ledger queries (spec 3), server actions (spec 5+), import parsing (spec 12).
- Multi-currency columns. `DEFAULT_CURRENCY` is a constant, not a column.
- Subcategory budgets, tags, attachments.

## 6. Definition of done

- [x] All seven sub-issues are complete.
- [x] The migration is applied on the dev DB and on a fresh DB (an empty schema, inside a rolled-back transaction).
- [x] `npm run db:finance:verify` passes.
- [x] `db.query.*` works for every finance table.
- [x] Specs 2, 3 and 5 can start without further schema changes.
