---
spec: "Finance Validation & Quality"
slug: finance-validation-and-quality
module: finance
status: draft
branch: feat/finance-tracker
order: 13
depends_on: ["finance-database-and-data-model", "finance-navigation-and-shell", "finance-ledger-and-carry-forward", "finance-overview-page", "finance-transactions", "finance-months-and-statements", "finance-accounts", "finance-budgets", "finance-recurring", "finance-reports", "finance-settings-setup-and-export", "finance-excel-import"]
---

# Spec: Finance Validation & Quality

<!-- gh-links -->
> **GitHub:** [Finance Spec 13 · Finance Validation & Quality (#109)](https://github.com/Rajnish-J/Task-Tracker/issues/109) · map: [Finance Tracker: wayfinder map (#82)](https://github.com/Rajnish-J/Task-Tracker/issues/82)

## 1. Context & goals

This is the quality gate for the module. It follows the health module's approach (`spec/spec 10 - health-validation-and-quality.md`):
- Zod and business rules run **before anything reaches the database**;
- every read and write enforces personal-only ownership;
- errors are friendly and field-level;
- automated tests cover the money maths and the import;
- a manual QA matrix covers every page and all three module switches.

Layering:

```
components/finance/*        client Zod parse before submit (fast feedback)
app/finance-actions.ts      "use server": parse FormData, uid from session, call core, revalidate
lib/finance/mutations.ts    ownership checks + business rules + DB writes (transactions)
lib/finance/schemas.ts      Zod: single source of truth
lib/finance/rules.ts        rules needing context (DB lookups, today, balances)
lib/finance/errors.ts       FinanceMutationError { code, message, fieldErrors }
```

## 2. Rule catalog

| Rule | Limit | Enforcement |
|---|---|---|
| Amount | ₹0.01 – ₹1,00,00,000 per transaction; paise precision (max 2 decimals) | Zod + DB check |
| Adjustment amount | non-zero, signed, same cap | Zod + DB check |
| `occurredOn` | `YYYY-MM-DD`; not after today (user TZ); ≥ today − 10 years | Zod + rules |
| Description | ≤ 200 chars, trimmed, control chars stripped | Zod |
| Names (account / category) | 1–60 chars, unique per scope (case- and emoji-insensitive) | Zod + DB unique |
| Kind ↔ category | income ↔ income category, expense ↔ expense category; transfer and adjustment have none | rules + DB check |
| Subcategory | must be a child of the chosen category | rules |
| Transfer | `toAccountId ≠ accountId`, both owned and not archived | Zod + rules + DB check |
| Archived account / category | not selectable for new rows; allowed on existing rows when editing | rules |
| Opening date | ≤ the account's first transaction date | rules |
| Category depth | 2 levels max | rules |
| Budget | top-level expense category, amount > 0, month = first of month | Zod + DB check |
| Recurring | `dayOfMonth` 1–31, `endMonth ≥ startMonth` | Zod |
| Bulk ops | 1–200 ids | Zod |
| Import | ≤ 5 MB, ≤ 20,000 rows, `.xlsx`, INR only | service |
| IDs | cuid2 strings, ownership verified | Zod + DB |

## 3. Sub-issues

### FT-VALID-01 · Zod schema catalog

- **Spec:** Finance Validation & Quality
- **Sub-issue:** Zod schema catalog
- **Issue:** [#181](https://github.com/Rajnish-J/Task-Tracker/issues/181)
- **Type:** Backend
- **Priority:** P0
- **Depends on:** FT-DB-01 ([#110](https://github.com/Rajnish-J/Task-Tracker/issues/110))

**Description**

Every finance input schema lives in `lib/finance/schemas.ts` and is shared by the client and the server.

**Tasks**

- [ ] Primitives: `moneySchema` (string | number → minor via `parseMoneyInput`), `isoDateSchema`, `monthSchema` (`YYYY-MM` → `YYYY-MM-01`), `idSchema`, `nameSchema`, `descriptionSchema`.
- [ ] Domain schemas:
  - transaction (discriminated union), update, bulk delete, bulk update;
  - account, opening balance, reconcile;
  - category, merge;
  - budget, recurring rule, post / skip occurrence;
  - settings, setup;
  - import options and decisions;
  - export query.
- [ ] Error messages written for humans: "Enter an amount above ₹0", not "Number must be greater than 0".

**Acceptance criteria**

- [ ] No server action parses input without a schema from this file.
- [ ] `lib/finance/__tests__/schemas.test.ts` covers valid and invalid cases for each schema.

**Validation / edge cases**

- Indian grouping (`1,00,000`), `₹` and spaces are accepted. `1.234` (3 decimals) is rejected.

---

### FT-VALID-02 · Business rules and cross-field validation

- **Spec:** Finance Validation & Quality
- **Sub-issue:** Business rules and cross-field validation
- **Issue:** [#182](https://github.com/Rajnish-J/Task-Tracker/issues/182)
- **Type:** Backend
- **Priority:** P0
- **Depends on:** FT-VALID-01 ([#181](https://github.com/Rajnish-J/Task-Tracker/issues/181)), FT-TXN-01 ([#137](https://github.com/Rajnish-J/Task-Tracker/issues/137))

**Description**

Rules that need context, applied in the mutation layer inside the same DB transaction as the write.

**Tasks**

- [ ] `lib/finance/rules.ts`:
  - `assertOwnedAccounts`
  - `assertCategoryMatchesKind`
  - `assertSubcategoryOf`
  - `assertNotArchived(forNew)`
  - `assertOpeningDateBeforeFirstTxn`
  - `assertNotFutureDate(today)`
  - `assertCategoryDepth`
  - `assertMergeCompatible`
- [ ] "Today" comes from the timezone cookie (`getHealthToday` pattern, wrapped as `getFinanceToday`).

**Acceptance criteria**

- [ ] Each rule has a unit test with a failing and a passing case.

**Validation / edge cases**

- Rules run in the server action even when the client has already validated.

---

### FT-VALID-03 · Ownership, authorization and personal-only enforcement

- **Spec:** Finance Validation & Quality
- **Sub-issue:** Ownership, authorization and personal-only enforcement
- **Issue:** [#183](https://github.com/Rajnish-J/Task-Tracker/issues/183)
- **Type:** Backend / Security
- **Priority:** P0
- **Depends on:** FT-VALID-01 ([#181](https://github.com/Rajnish-J/Task-Tracker/issues/181))

**Description**

Nobody can read or change another user's finances, and team context never applies.

**Tasks**

- [ ] Every query in `lib/finance/data.ts`, `reports.ts`, `export.ts` and `import/service.ts` filters `userId = uid` from `getCurrentUserId()`.
- [ ] Every mutation loads the target rows `WHERE id = $1 AND userId = uid`. Not found → `NOT_FOUND`, the same as non-existent (no existence leak).
- [ ] Route params (`[accountId]`, `[month]`) → `notFound()` for foreign or invalid values.
- [ ] The export route and import actions check the session first.
- [ ] Undo tokens are bound to `uid` and verified by HMAC.
- [ ] A grep check in CI or the PR checklist: no `teamId` in `lib/finance/**` or `app/finance-actions.ts`.

**Acceptance criteria**

- [ ] A test with two users: user B's attempts to read, edit, delete or export user A's rows by id all fail with not-found.

**Validation / edge cases**

- `revalidatePath` only targets `/finance` paths.

---

### FT-VALID-04 · Error handling and user-facing messages

- **Spec:** Finance Validation & Quality
- **Sub-issue:** Error handling and user-facing messages
- **Issue:** [#184](https://github.com/Rajnish-J/Task-Tracker/issues/184)
- **Type:** Full-stack
- **Priority:** P0
- **Depends on:** FT-VALID-02 ([#182](https://github.com/Rajnish-J/Task-Tracker/issues/182))

**Description**

Failures say what happened and what to do next.

**Tasks**

- [ ] `FinanceMutationError` codes, each mapped to a message (`lib/finance/errors.ts`):
  - `VALIDATION`
  - `NOT_FOUND`
  - `ARCHIVED`
  - `IN_USE` ("This category has 214 transactions…")
  - `CONFLICT` (unique)
  - `IMPORT_FILE`
  - `IMPORT_CHANGED`
  - `UNDO_EXPIRED`
- [ ] Postgres errors (FK restrict 23503, unique 23505, check 23514) are mapped to codes, never shown raw.
- [ ] Forms show inline field errors plus a toast. Page sections show an error card with Retry.
- [ ] Toasts use the existing `sonner` and `lib/toast-action.ts` patterns.

**Acceptance criteria**

- [ ] No raw SQL or stack text reaches the UI in any tested failure path.

**Validation / edge cases**

- Unexpected errors log server-side with the action name, and show "Something went wrong. Please try again."

---

### FT-VALID-05 · Automated tests

- **Spec:** Finance Validation & Quality
- **Sub-issue:** Automated tests
- **Issue:** [#185](https://github.com/Rajnish-J/Task-Tracker/issues/185)
- **Type:** Testing
- **Priority:** P1
- **Depends on:** FT-LEDGER-05 ([#131](https://github.com/Rajnish-J/Task-Tracker/issues/131)), FT-IMPORT-09 ([#180](https://github.com/Rajnish-J/Task-Tracker/issues/180))

**Description**

Vitest suites in `lib/finance/__tests__/`, run by `npm test` in CI (`.github/workflows/ci.yml`).

**Tasks**

- [ ] `ledger.test.ts`, `money.test.ts` (FT-LEDGER-05).
- [ ] `schemas.test.ts`, `rules.test.ts`.
- [ ] `import/monthly-sheets.test.ts`, `import/money-manager.test.ts`: parse fixture workbooks built in the test from row arrays, then assert counts, dates (including Excel serial with time), amounts in paise and transfers.
- [ ] `import/classify.test.ts`: checkpoint detection, including all 4 look-alikes; outcome maths reproducing the FT-IMPORT-09 table; duplicate and fingerprint behaviour.
- [ ] `import/mapping.test.ts`: every source pair from both files resolves through the default table.
- [ ] `recurring.test.ts`: due calculation, day clamping, idempotency.
- [ ] `budgets.test.ts`: default vs override resolution.
- [ ] `modules.test.ts`: `getActiveModule` (FT-NAV-01).
- [ ] An export round-trip: build a workbook, parse it back, and get 0 new rows.

**Acceptance criteria**

- [ ] `npm test` passes locally and in CI.
- [ ] Coverage is ≥ 90% for `lib/finance/ledger.ts`, `import/classify.ts` and `import/*-sheets|money-manager.ts`.

**Validation / edge cases**

- No test uses the real personal workbooks. The fixtures are anonymised subsets.

---

### FT-VALID-06 · Manual QA matrix and non-functional checks

- **Spec:** Finance Validation & Quality
- **Sub-issue:** Manual QA matrix and non-functional checks
- **Issue:** [#186](https://github.com/Rajnish-J/Task-Tracker/issues/186)
- **Type:** QA
- **Priority:** P1
- **Depends on:** all other FT sub-issues

**Description**

A pass over every page and flow before the module ships.

**Tasks**

- [ ] **Pages × viewports** (360 / 768 / 1440, light and dark): Overview, Transactions, Months, Month statement, Accounts, Account detail, Budgets, Recurring, Reports, Import, Settings, Categories, Setup.
  - Each shows the correct active rail or dock item, one `<h1>`, and loading, empty and error states.
- [ ] **Module switching**, all 6 paths:
  - from the Tasks dropdown;
  - from the Health rail cluster and profile menu;
  - from the Finance rail cluster, profile menu and phone More sheet.
- [ ] **Carry-forward scenarios:**
  - your 10k / 8k example entered by hand in a fresh account;
  - edit Jan → Feb and later months update;
  - delete + undo restores;
  - a transfer leaves the total unchanged;
  - a deficit carries negative.
- [ ] **Import:** the FT-IMPORT-09 procedure, with the numbers checked; re-import gives 0; undo restores.
- [ ] **Non-functional:**
  - Overview < 1 s;
  - Transactions month with 98 rows smooth;
  - 24-month ledger < 150 ms;
  - export of all history < 3 s;
  - keyboard-only add / edit / delete;
  - screen-reader labels on the rail, charts and dialogs.
- [ ] `tsc --noEmit`, `npm run lint` and `npm run build` pass. All finance routes build as dynamic.

**Acceptance criteria**

- [ ] The matrix is recorded in this spec's implementation notes, with any defects filed as `bug` + `finance-tracker`.

**Validation / edge cases**

- Run once more after the "Finance look and feel" prototype ticket's visual changes land.

## 4. Out of scope

- Load testing beyond a single user's realistic history.
- E2E browser automation (manual matrix in v1).

## 5. Definition of done

- [ ] Every action validates with a shared schema and business rules.
- [ ] Ownership tests pass.
- [ ] The automated suites and the manual matrix are complete.
- [ ] The import numbers in FT-IMPORT-09 are confirmed on the dev DB.

## Implementation notes

Built on `feat/finance-validation-and-quality`, one commit per sub-issue.

- **FT-VALID-01:** the shared primitives (`moneySchema`, `isoDateSchema`, `monthSchema`, `idSchema`, `nameSchema`, `descriptionSchema`) are exported from `lib/finance/schemas.ts`; `importDecisionsSchema` is re-exported there. `monthSchema` gives the app's month key (`YYYY-MM`), not `YYYY-MM-01`.
- **FT-VALID-02:** `lib/finance/rules.ts` holds the context rules as plain functions over loaded rows. The mutation layer calls them in the same transaction as the write. `getFinanceToday` is in `lib/finance/today.ts`.
- **FT-VALID-03:** `ownership.test.ts` is the static guard. The two-user test is `integration/ownership.test.ts` and needs `TEST_DATABASE_URL`.
- **FT-VALID-04:** codes keep health's lowercase style: `invalid` (VALIDATION), `not_found`, `archived`, `in_use`, `conflict`, `import_file`, `import_changed`, `undo_expired`. `mapDatabaseError` covers 23001, 23503, 23505 and 23514.
- **FT-VALID-05:** the spec's `classify.test.ts` is `import/checkpoints.test.ts` plus `import/plan.test.ts`; `modules.test.ts` is `lib/__tests__/modules.test.ts`.
- **FT-VALID-06:** the matrix is [`spec/qa/finance-qa-matrix.md`](../qa/finance-qa-matrix.md). Automated gates are recorded; the browser, performance and dev-DB rows are still to run.
