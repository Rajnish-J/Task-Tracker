---
spec: "Health Nutrition Tracking"
slug: health-nutrition-tracking
module: health
status: draft
branch: feat/health-tracker
order: 5
depends_on: ["health-food-catalog", "health-dashboard"]
---

# Spec: Health Nutrition Tracking

## 1. Context & goals

Nutrition is the biggest data domain in the module. The user logs meals (breakfast, lunch, dinner, snack), each containing one or more foods with a quantity. The app computes calories, macros, sugar, fiber, and eleven micronutrients from the food catalog and stores a snapshot.

Two surfaces:

1. **Logging** — the meal composer dialog, reachable from "+ Add" on the dashboard and every detail page.
2. **Analysis** — one detail page per nutrient, all sharing one layout, each with a range filter, chart, totals, and editable entry list.

Goals:

- Never trust client totals; recompute on the server inside one transaction.
- One entry edit must update the meal totals and the dashboard without a full reload.
- Every nutrient page answers "am I under/over target, and which foods contributed?"
- Micronutrients get their own page with RDA coverage.

## 2. Routes and pages

| Route | Data |
|---|---|
| `/health/calories` | kcal total, per-meal split, daily trend, entries |
| `/health/carbs` | carbs g + % of calories, top contributors |
| `/health/sugar` | sugar g vs limit, top contributors |
| `/health/protein` | protein g vs target, per-meal distribution |
| `/health/fat` | fat g, saturated fat, % of calories |
| `/health/fiber` | fiber g vs target |
| `/health/micro-nutrients` | 11 micros vs RDA, coverage ring, per-nutrient list |

All accept `?range=`, `?add=food`, and `?entry=<id>`.

Shared components:

```
components/health/nutrition-detail-view.tsx     server-rendered page body
components/health/nutrition-metric-summary.tsx  hero totals + target progress
components/health/nutrition-trend-chart.tsx     client chart
components/health/nutrition-entries-table.tsx   grouped by date + meal
components/health/meal-log-dialog.tsx           add/edit meal
components/health/food-entry-row.tsx            one editable row
```

## 3. Sub-issues

### HT-NUTRI-01 · Meal composer dialog

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Meal composer dialog
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-FOOD-06, HT-ADD-01

**Description**

A dialog for logging one meal with multiple food rows. It is opened directly from `/health/calories?add=food` or from the dashboard category chooser.

**Tasks**

- [ ] `components/health/meal-log-dialog.tsx` (client):
  - date picker, defaults to today, max today
  - meal type segmented control (Breakfast / Lunch / Dinner / Snack) with a smart default by local time
  - repeatable food rows using the combobox + quantity input
  - running totals footer (kcal, P, C, F, sugar, fiber)
  - notes field (max 300 chars)
  - add-row / remove-row actions; minimum one row to submit
  - "Save meal" disabled while submitting or when any row is invalid
  - success: toast, close, `router.refresh()`
- [ ] Support edit mode: hydrate date, meal type, notes, and existing entries.
- [ ] Keep a local `useReducer`/state array keyed by a temporary row id.
- [ ] Warn on close with unsaved rows (`Dialog` `onOpenChange` guard).
- [ ] Mobile: full-height sheet-style dialog; sticky footer totals.

**Acceptance criteria**

- [ ] Logging 2 rotis + dal creates one meal log and two entries.
- [ ] Totals update as quantities change.
- [ ] Empty meal cannot be saved.
- [ ] Meal type defaults sensibly (before 11:00 breakfast, 11–16 lunch, 16–19 snack, after 19 dinner).
- [ ] Closing with data prompts for confirmation.

**Validation / edge cases**

- A date in the future is blocked.
- Duplicate identical rows are allowed but the UI may collapse them with a "2×" badge.
- If a search result is stale (food deleted), the server rejects the entry with a readable error.

---

### HT-NUTRI-02 · Server-side nutrient computation and transactional insert

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Server-side nutrient computation and transactional insert
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-NUTRI-01

**Description**

The server action receives food ids, quantities, and units. It reloads each food, validates ownership/visibility, computes nutrients with `scaleNutrients`, and inserts the meal + entries atomically.

**Tasks**

- [ ] `createMealLog(input)` in `lib/health/mutations.ts`:
  - Zod parse (`mealLogSchema`)
  - verify every `foodItemId` exists and is global or owned by the user
  - recompute `quantityInBase` and every nutrient
  - `db.transaction`: insert `MealLog`, then entries
  - return the meal id
- [ ] `updateMealLog(input)`:
  - verify meal ownership
  - compare rows; update/insert/delete entries
  - recompute changed rows
- [ ] `deleteMealLog(id)` with ownership check.
- [ ] `createFoodEntry(mealLogId, input)` and `updateFoodEntry(entryId, input)` for single-row edits.
- [ ] Add `"use server"` wrappers in `app/health-actions.ts`:
  - `createMeal(formData)` / `updateMeal(formData)` / `deleteMeal(formData)` / `deleteFoodEntry(formData)`
  - revalidate `/health`, the active metric path, and `/health/settings/foods` if customs changed.
- [ ] Never accept `calories` or any nutrient from the request body.
- [ ] Wrap failures in `HealthValidationError` and map them to a toast in the UI.

**Acceptance criteria**

- [ ] A manipulated request cannot inject calories.
- [ ] A failed entry insert rolls back the meal.
- [ ] Entry rows store the exact server-computed values.
- [ ] Editing a quantity updates only that entry's snapshot.
- [ ] Deleting a meal removes entries via cascade.

**Validation / edge cases**

- Batch max 50 entries per meal.
- `quantityInBase` is capped at 5,000 g/ml per entry.
- Unit mismatch (ml food logged as g) is rejected.
- Two concurrent edits to the same entry: last write wins; no partial rows.

---

### HT-NUTRI-03 · Calories detail page

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Calories detail page
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-NUTRI-02, HT-DASH-02

**Description**

`/health/calories` is the flagship detail page and the template for the other nutrition pages.

**Layout**

1. Header: title "Calories", range filter, "+ Add food".
2. Hero: total kcal in range, daily average, target, remaining/over, progress ring.
3. Chart: daily kcal bars with a target line; a 7-day moving average when range ≥ 14 days.
4. Meal breakdown: breakfast/lunch/dinner/snack totals and share.
5. Entries: grouped by date → meal; each row shows food, quantity, kcal, and actions (edit, delete).
6. Empty state with "Log your first meal".

**Tasks**

- [ ] `app/(workspace)/(health)/(app)/health/calories/page.tsx` (server) calls `getNutritionDetail({ metric: "calories", range })`.
- [ ] `getNutritionDetail` in `lib/health/data.ts` returns totals, target, per-day series, per-meal totals, top contributors, and entries grouped by date/meal.
- [ ] Create `components/health/nutrition-detail-view.tsx` with the shared layout and a metric prop.
- [ ] Entry edit opens the row editor; delete asks for confirmation.
- [ ] Add a "Repeat yesterday" quick action (from spec 9) when the range is today.
- [ ] Use `format(date, "EEE, MMM d")` section headers.

**Acceptance criteria**

- [ ] Totals match the dashboard for the same range.
- [ ] Target line uses the profile's `calorieTarget`.
- [ ] Entries are sorted newest date → oldest, meal order → created time.
- [ ] Editing/deleting refreshes the hero, chart, and table.
- [ ] Works with 0, 1, and 30 days of data.

**Validation / edge cases**

- Over-target days are highlighted but not blocked.
- Calories can come from entries only; water/activity do not add or subtract here (burned is shown on the activity page).
- A deleted food shows its snapshot name with a small "catalog item removed" hint.

---

### HT-NUTRI-04 · Macro detail pages (carbs, sugar, protein, fat, fiber)

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Macro detail pages (carbs, sugar, protein, fat, fiber)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-NUTRI-03

**Description**

Five pages share one component, differing only by metric config: value, unit, target/limit, percentage of calories, accent, and helper copy.

**Tasks**

- [ ] Extend the metric registry with:
  - `carbs`: `% of calories`, target 45–65% (or `carbTargetG`)
  - `sugar`: limit, warn when > 10% of calories, show "added sugar" note
  - `protein`: target g, per-kg body weight hint
  - `fat`: total + saturated fat split, % of calories
  - `fiber`: target g (14 g per 1,000 kcal)
- [ ] Each page: hero, chart, top 5 contributing foods, entries table.
- [ ] Sugar page adds a red band above the limit and a "biggest sugar sources" list.
- [ ] Protein page adds a per-meal distribution bar (even distribution hint).
- [ ] Fat page adds a saturated/unsaturated proportion bar.
- [ ] Add page files under each route, all thin wrappers over `NutritionDetailView`.

**Acceptance criteria**

- [ ] All five routes render with the shared component.
- [ ] Each page's target comes from the profile or the RDA fallback.
- [ ] Top contributors are correct (sum of food entries by nutrient).
- [ ] Percent-of-calories math uses 4/4/9 kcal per gram.
- [ ] Cross-navigation through the metric tabs preserves the range.

**Validation / edge cases**

- `carbs` includes sugar; label explains it.
- Sugar has a **limit**, not a goal: progress bar turns rose when exceeded.
- Fiber has no upper limit; never show a negative "remaining".
- If calories are 0, percentage shows `—`.

---

### HT-NUTRI-05 · Micronutrients detail page

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Micronutrients detail page
- **Type:** Frontend / Backend
- **Priority:** P1
- **Depends on:** HT-NUTRI-03

**Description**

`/health/micro-nutrients` shows the eleven tracked micronutrients against the RDA for the user's sex/age. The dashboard's "Micros" card shows the coverage percentage and links here.

**Tasks**

- [ ] Add `MICRO_NUTRIENTS` to the registry: sodium, potassium, calcium, iron, magnesium, zinc, vitamin A, vitamin C, vitamin D, vitamin B12, folate — with unit (mg/µg), RDA by sex and age band (25–30 default), and upper limits where relevant.
- [ ] Data helper aggregates each micro from `FoodEntry` for the range.
- [ ] UI:
  - coverage ring ("6 of 11 met")
  - grid of nutrient rows: current, RDA, progress bar, status chip (Low / On track / High)
  - sodium shows an upper-limit bar (over = rose)
  - "Top sources" per nutrient (optional expandable row)
- [ ] Add a note that values are estimates and not medical advice.
- [ ] Range totals are shown as **daily averages** for multi-day ranges.

**Acceptance criteria**

- [ ] RDA values are correct for a 25–30-year-old male and female.
- [ ] Coverage percentage matches the dashboard card.
- [ ] Sodium over-limit is visually distinct.
- [ ] Missing data shows 0 with a "Low" chip, not blank.
- [ ] Page is readable on mobile (stacked bars).

**Validation / edge cases**

- RDA constants live in `lib/health/constants.ts`, not inline JSX.
- Pregnancy/athlete adjustments are out of scope; document it.
- Micros with no catalog data (e.g. B12 in vegetarian foods) may legitimately show low; add a helper note.

---

### HT-NUTRI-06 · Edit and delete entries

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Edit and delete entries
- **Type:** Frontend / Backend
- **Priority:** P1
- **Depends on:** HT-NUTRI-02

**Description**

Users will mistype quantities. Editing must be quick and must recalculate the snapshot.

**Tasks**

- [ ] Row actions: edit (pencil) and delete (trash) with an accessible label.
- [ ] Edit opens a compact dialog (or inline popover) with quantity, unit, and meal type.
- [ ] Delete uses `AlertDialog` or a confirmation dialog; after delete show an undo toast for 5 seconds (`sonner.action`).
- [ ] Server actions: `updateFoodEntry`, `deleteFoodEntry`.
- [ ] After mutation: `router.refresh()`; optimistic row removal is optional.
- [ ] Deleting the last entry of a meal deletes the empty meal log (or leaves an empty meal? decide: delete it).
- [ ] Add bulk delete for a whole day? Out of scope; single row only in v1.

**Acceptance criteria**

- [ ] Changing 2 rotis to 1 roti halves that row's nutrients.
- [ ] Delete removes the row and updates totals.
- [ ] Undo restores the exact snapshot (re-insert from the returned payload) or re-creates it server-side.
- [ ] No stale totals after mutation.
- [ ] Keyboard and screen-reader accessible.

**Validation / edge cases**

- Ownership check on `entryId` before update/delete.
- Undo after a page navigation is out of scope; the toast only works on the current page.
- Empty meal deletion must not cascade unexpected data (it only owns entries).

---

### HT-NUTRI-07 · Nutrition validation and duplicate handling

- **Spec:** Health Nutrition Tracking
- **Sub-issue:** Nutrition validation and duplicate handling
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-NUTRI-02, HT-VALID-02

**Description**

Define and enforce the nutrition-specific rules shared by the composer, entry edit, import preview, and server actions.

**Tasks**

- [ ] `mealLogSchema`: date ≤ today, meal type enum, notes ≤ 300, 1–50 entries, unique temporary row ids.
- [ ] `foodEntrySchema`: food id required, quantity 0.1–5,000, unit enum, unit compatible with food base unit, piece requires `servingSizeG`.
- [ ] Server checks: food exists, visible to user, `quantityInBase ≤ 5,000`.
- [ ] Duplicate protection: a debounce/idempotency key on the submit button; server ignores an identical `(mealLogId, foodItemId, quantity, unit)` inserted within 10 seconds.
- [ ] Nutrient sanity after scaling: no negative values; calories ≤ 20,000 per entry; macros ≤ quantityInBase (can't have 200 g protein in 100 g food).
- [ ] Friendly messages: "That quantity is too large", "This food is measured in ml", "Pick at least one food".
- [ ] Unit tests for the schemas and the 10-second duplicate guard.

**Acceptance criteria**

- [ ] Invalid quantities are rejected client-side and server-side.
- [ ] Double-clicking Save does not create two meals.
- [ ] A malformed payload returns field errors, not a 500.
- [ ] Rules are defined once in `lib/health/validation.ts`.

**Validation / edge cases**

- Rounding should not make sugar > carbs or saturated fat > fat after scaling; clamp with a tiny epsilon and log a warning.
- Timezone: compare date strings, not `Date` objects.
- Do not block a meal just because it is high in calories; warn only.

## 4. Out of scope

- Water and activity logging (specs 6–7).
- Food import internals (spec 4).
- Calorie targets and TDEE math (spec 3).
- Medical advice or diet prescriptions.

## 5. Definition of done

- [ ] Meal create/edit/delete works end to end.
- [ ] Seven nutrition detail pages render from the shared template.
- [ ] Server-side nutrient computation is the only source of truth.
- [ ] Micronutrient RDA page matches the dashboard coverage.
- [ ] Validation rules are centralized and tested.
- [ ] Editing/deleting updates dashboard totals without a reload.
