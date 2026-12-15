# Finance Tracker · QA matrix

The pre-merge checklist for the finance module: spec 13, FT-VALID-06 ([#186](https://github.com/Rajnish-J/Task-Tracker/issues/186)).

- **When to run it:** before `feat/financial-tracker` is merged into `main`.
- **How to run it:** work through every row and record the result, date and notes. Attach desktop and phone screenshots to the PR. File defects as `bug` + `finance-tracker`.
- **Which account:** use a brand-new account for the setup, add-flow and validation rows, and the real dev account for the carry-forward, import and performance rows.
- **Run it again** after the "Finance look and feel" prototype ticket ([#96](https://github.com/Rajnish-J/Task-Tracker/issues/96)) lands its visual changes.

**Result key:**

- ✅ pass
- ❌ fail, with a link to the issue
- ⏭ not applicable
- ⬜ not run yet

The rows marked *(automated)* run in CI on every PR, through `npm run test:coverage`.

## 0. Automated gates

| # | Check | How | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| A1 | Unit tests pass | `npm test` | ✅ | 2026-12-15 | 887 passed and 10 skipped (the two integration suites) |
| A2 | Coverage gates | `npm run test:coverage` | ✅ | 2026-12-15 | ledger, money and reconcile 100% (gate 95%); import checkpoints 100%, money-manager 100%, monthly-sheets 90.67% (gate 90%); finance schemas 92%, rules 100%, errors 100% (gate 90%) |
| A3 | Typecheck and lint | `npx tsc --noEmit`, `npm run lint` | ✅ | 2026-12-15 | 0 errors. One existing warning in a table file outside finance |
| A4 | Production build, every finance route dynamic | `npm run build` | ✅ | 2026-12-15 | All `/finance` routes are `ƒ` (dynamic). CI repeats it with a throwaway `DATABASE_URL` |
| A5 | No `teamId` in the finance module | `ownership.test.ts` *(automated)* | ✅ | 2026-12-15 | |
| A6 | No server action reads a `userId` from the request; every write core takes the session's `userId` first | `ownership.test.ts` *(automated)* | ✅ | 2026-12-15 | |
| A7 | Every UPDATE and DELETE in the write cores is scoped by user | `ownership.test.ts` *(automated)* | ✅ | 2026-12-15 | |
| A8 | `revalidatePath` only targets `/finance` | `ownership.test.ts` *(automated)* | ✅ | 2026-12-15 | |
| A9 | Two-user isolation and the cascade on user delete | `TEST_DATABASE_URL=… npm test` | ⬜ | | Needs a scratch Neon branch with the finance schema applied. Never run it against production |
| A10 | Postgres errors never reach the UI as raw text | `errors.test.ts` *(automated)* | ✅ | 2026-12-15 | 23001, 23503, 23505 and 23514 map to friendly codes |
| A11 | Export → import round trip adds 0 rows | `export-roundtrip.test.ts` *(automated)* | ✅ | 2026-12-15 | |
| A12 | FT-IMPORT-09 numbers (File A 952 new / 4 checkpoints, File B 206 new / 2 checkpoints, per-month totals) | `import/plan.test.ts` *(automated)* | ✅ | 2026-12-15 | Runs on the anonymised fixtures |

## 1. Pages × viewports

Check each page at 360, 768 and 1440 px, in light and dark. Each shows the correct active rail or dock item, **one** `<h1>`, and its loading, empty and error states.

| # | Page | 360 | 768 | 1440 | Light | Dark | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PG1 | Overview `/finance` | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG2 | Transactions | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | Cards on a phone, table on desktop |
| PG3 | Months | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG4 | Month statement | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG5 | Accounts | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG6 | Account detail | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG7 | Budgets | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG8 | Recurring | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG9 | Reports | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG10 | Import | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG11 | Settings | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG12 | Categories | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |
| PG13 | Setup | ⬜ | ⬜ | ⬜ | ⬜ | ⬜ | |

## 2. Module switching

| # | Path | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| M1 | Tasks dropdown → Finance | ⬜ | | |
| M2 | Tasks dropdown → Health | ⬜ | | |
| M3 | Health rail cluster → Finance | ⬜ | | |
| M4 | Health profile menu → Finance | ⬜ | | |
| M5 | Finance rail cluster → Tasks and Health | ⬜ | | |
| M6 | Finance profile menu and the phone More sheet → Tasks and Health | ⬜ | | |
| M7 | `getActiveModule` picks the right module for every URL | ✅ | 2026-12-15 | `lib/__tests__/modules.test.ts` *(automated)* |

## 3. Carry-forward scenarios

| # | Scenario | Expected | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| C1 | Enter the ₹10,000 / ₹8,000 example by hand in a fresh account | The next month opens with the carried-forward balance | ⬜ | | The maths is covered by `ledger.test.ts` *(automated)* |
| C2 | Edit January, then look at February and later | Every later month updates | ⬜ | | |
| C3 | Delete a transaction, then Undo | Balances return to what they were | ⬜ | | |
| C4 | Add a transfer between two accounts | The total across accounts is unchanged | ⬜ | | |
| C5 | Spend more than the balance | The deficit carries forward as a negative | ⬜ | | |

## 4. Import

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| I1 | The FT-IMPORT-09 procedure on the dev DB: File A 952 new / 4 checkpoints, File B 206 new / 2 checkpoints, Bank ₹2,63,170.00, Cash ₹2,549.00 | ⬜ | | `npm run db:finance:import`. Numbers verified against fixtures in A12; the dev-DB run is still to do |
| I2 | Importing either file again inserts 0 rows | ⬜ | | The plan logic is covered by A11 and A12 |
| I3 | Importing the app's own export inserts 0 rows | ⬜ | | The plan logic is covered by A11 |
| I4 | Undo restores the previous state, and is blocked while a later import depends on the batch | ⬜ | | |
| I5 | A CSV, a password-protected file, a corrupt file and a file over 5 MB each show a file error, not a 500 | ⬜ | | |

## 5. Validation

| # | Check | Expected | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| V1 | Amount 0 | "Enter an amount above ₹0." under the amount | ⬜ | | |
| V2 | Amount `1.234` | "Enter the amount in rupees and paise…" | ⬜ | | |
| V3 | Amount `1,00,000` and `₹ 250` | Accepted | ⬜ | | |
| V4 | Amount above ₹1 crore | "That amount is above ₹1 crore." | ⬜ | | |
| V5 | Future date | "The date can't be in the future." | ⬜ | | |
| V6 | Transfer to the same account | "Choose two different accounts." | ⬜ | | |
| V7 | Duplicate account or category name, with and without an emoji | Inline conflict message | ⬜ | | |
| V8 | Delete a category or account that is in use | The message says how many, and offers merge or archive | ⬜ | | |
| V9 | Pick an archived account for a new transaction | "That account is archived…" | ⬜ | | |
| V10 | Opening date after the account's first transaction | Message on the opening date | ⬜ | | |
| V11 | Focus moves to the first invalid field after a failed save | | ⬜ | | |
| V12 | Values stay in the form after a server error | | ⬜ | | |

## 6. Non-functional

| # | Check | Target | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| P1 | Overview server render | < 1 s | ⬜ | | |
| P2 | Transactions month with 98 rows | Scrolls smoothly | ⬜ | | |
| P3 | 24-month ledger | < 150 ms | ⬜ | | |
| P4 | Export of all history | < 3 s | ⬜ | | |
| X1 | Add, edit and delete with the keyboard only | | ⬜ | | |
| X2 | Focus is visible, and dialogs trap and return focus | | ⬜ | | |
| X3 | Screen-reader labels on the rail, charts and dialogs | | ⬜ | | |
| X4 | Errors are announced | | ⬜ | | |

## 7. Error states

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| E1 | A forced 500 in an action: "Something went wrong. Please try again.", no raw error text | ⬜ | | |
| E2 | A failing page section shows the error card with Retry | ⬜ | | |
| E3 | Offline add: a toast, and the form keeps its values | ⬜ | | |
| E4 | Undo after the window: "Undo is no longer available." | ⬜ | | |

## 8. Security

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| SEC1 | Two accounts can't see each other's data, by URL or by id | ⬜ | | Also covered by A9 |
| SEC2 | No `userId` in any request payload (network tab) | ⬜ | | |
| SEC3 | The export route returns 401 when signed out | ⬜ | | |
| SEC4 | A guessed account id or month gives a 404 / "no longer exists", never "forbidden" | ⬜ | | |

## Sign-off

- [ ] Every row above is ✅ or ⏭.
- [ ] No P0 or P1 bug is open.
- [ ] The console has no errors or warnings during the full flow.
- [ ] The spec folder matches what shipped.
