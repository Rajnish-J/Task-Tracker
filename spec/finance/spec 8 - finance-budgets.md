---
spec: "Budgets Page"
slug: finance-budgets
module: finance
status: draft
branch: feat/finance-tracker
order: 8
depends_on: ["finance-database-and-data-model", "finance-navigation-and-shell", "finance-transactions"]
---

# Spec: Budgets Page (`/finance/budgets`)

<!-- gh-links -->
> **GitHub:** [Finance Spec 8 · Budgets Page (#104)](https://github.com/Rajnish-J/Task-Tracker/issues/104) · map: [Finance Tracker: wayfinder map (#82)](https://github.com/Rajnish-J/Task-Tracker/issues/82)

## 1. Context & goals

Set a monthly limit per expense category (e.g. Food & Dining ≤ ₹8,000) and see budget vs actual for any month.

- A **default** budget applies to every month. A **month override** changes one month only.
- Warnings appear before you overspend, not just after.
- **This is not the balance carry-forward.** Unspent *budget* does not roll over in v1 (⚑ pending: Budget amounts and budget rollover ([#95](https://github.com/Rajnish-J/Task-Tracker/issues/95))). Unspent *money* always carries forward through the ledger (spec 3).

```
app/(workspace)/(finance)/(app)/finance/budgets/page.tsx
components/finance/budgets/budget-table.tsx
components/finance/budgets/budget-dialog.tsx
components/finance/budgets/budget-meter.tsx
lib/finance/budgets.ts         resolveBudgets(month): default ⊕ override, spentByCategory
```

## 2. Sub-issues

### FT-BUDGET-01 · Budget data layer (default + month override)

- **Spec:** Budgets Page
- **Sub-issue:** Budget data layer (default + month override)
- **Issue:** [#153](https://github.com/Rajnish-J/Task-Tracker/issues/153)
- **Type:** Backend
- **Priority:** P0
- **Depends on:** FT-DB-05 ([#114](https://github.com/Rajnish-J/Task-Tracker/issues/114)), FT-TXN-01 ([#137](https://github.com/Rajnish-J/Task-Tracker/issues/137))

**Description**

Resolve the effective budget per category for a month, along with the spend.

**Tasks**

- [ ] `resolveBudgets(uid, month)` → `[{ categoryId, budgetMinor, source: "default" | "override", spentMinor, remainingMinor, pct }]`.
  - An override wins over the default.
  - Spend is the sum of `expense` rows in the category, subcategories included.
- [ ] Unbudgeted categories with spend are returned separately as `unbudgeted[]`.
- [ ] Cores and actions:
  - `setBudget(categoryId, amount, scope: "default" | "month", month?)`;
  - `clearBudget(categoryId, scope, month?)`.
- [ ] Zod: top-level expense categories only; amount 1 … max.

**Acceptance criteria**

- [ ] A default of ₹8,000 plus a Dec override of ₹12,000 → Nov ₹8,000 and Dec ₹12,000.
- [ ] Clearing the override reverts Dec to ₹8,000.

**Validation / edge cases**

- Budgets for archived categories are kept but hidden. Spend in them still counts toward history.

---

### FT-BUDGET-02 · Budgets page: budget vs actual

- **Spec:** Budgets Page
- **Sub-issue:** Budgets page: budget vs actual
- **Issue:** [#154](https://github.com/Rajnish-J/Task-Tracker/issues/154)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** FT-BUDGET-01 ([#153](https://github.com/Rajnish-J/Task-Tracker/issues/153)), FT-NAV-08 ([#124](https://github.com/Rajnish-J/Task-Tracker/issues/124))
- ⚑ pending: Budget amounts and budget rollover ([#95](https://github.com/Rajnish-J/Task-Tracker/issues/95)) (amounts are entered by you; the page works without them)

**Description**

A month-scoped table of every expense category.

**Tasks**

- [ ] Summary strip: total budgeted, total spent, remaining, and the number of categories over budget.
- [ ] Rows:
  - category (emoji);
  - a meter;
  - spent / budget;
  - remaining (or "over by");
  - a "Default" or "This month only" tag;
  - inline edit of the amount, with a scope toggle.
- [ ] **Suggestions:** when no budget is set, show "Avg last 6 months: ₹X" with a one-click "Use".
- [ ] Unbudgeted spend section: categories with spend but no budget, each with "Set budget".
- [ ] Clicking a row → `/finance/transactions?month=…&category=<id>`.
- [ ] Phones: card list.

**Acceptance criteria**

- [ ] The totals equal the Overview budget widget for the same month.
- [ ] Editing an amount updates the meters without a full reload.

**Validation / edge cases**

- Days left in the current month are shown ("12 days left · ₹X/day to stay on budget"). Past months show final values.

---

### FT-BUDGET-03 · Overspend warnings across pages

- **Spec:** Budgets Page
- **Sub-issue:** Overspend warnings across pages
- **Issue:** [#155](https://github.com/Rajnish-J/Task-Tracker/issues/155)
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** FT-BUDGET-01 ([#153](https://github.com/Rajnish-J/Task-Tracker/issues/153)), FT-TXN-02 ([#138](https://github.com/Rajnish-J/Task-Tracker/issues/138))

**Description**

Warnings appear where you spend, not only on this page.

**Tasks**

- [ ] Thresholds: < 80% neutral, 80–100% warning, > 100% destructive (`lib/finance/constants.ts`).
- [ ] Add dialog: after picking a budgeted category, show "Food: ₹6,200 of ₹8,000 used · this makes it 84%".
- [ ] Toast after saving when the transaction crosses 80% or 100%.
- [ ] Rail badge on Budgets: a dot when any category is over budget in the current month.

**Acceptance criteria**

- [ ] Crossing 100% shows exactly one warning toast per category per month.

**Validation / edge cases**

- No warnings appear for past months.

---

### FT-BUDGET-04 · Copy last month and bulk edit

- **Spec:** Budgets Page
- **Sub-issue:** Copy last month and bulk edit
- **Issue:** [#156](https://github.com/Rajnish-J/Task-Tracker/issues/156)
- **Type:** Full-stack
- **Priority:** P1
- **Depends on:** FT-BUDGET-02 ([#154](https://github.com/Rajnish-J/Task-Tracker/issues/154))

**Description**

Fast setup for a new month.

**Tasks**

- [ ] "Copy from last month": creates month overrides equal to last month's effective budgets, with a preview first.
- [ ] "Make these the defaults": promotes this month's overrides to defaults.
- [ ] "Edit all" mode: a column of inputs with one Save, in a single DB transaction.

**Acceptance criteria**

- [ ] Copying when overrides already exist asks before overwriting.

**Validation / edge cases**

- Copying into a past month is allowed (for back-filling) and is labelled as such.

## 3. Out of scope

- Budget rollover (pending ticket; default is no rollover).
- Subcategory budgets, income targets, savings goals.

## 4. Definition of done

- [ ] You can set default and per-month budgets and see budget vs actual for any month.
- [ ] Overspend warnings appear in the add flow and on the rail.
