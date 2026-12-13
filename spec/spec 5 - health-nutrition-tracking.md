---
spec: "Health Nutrition Tracking"
slug: health-nutrition-tracking
module: health
status: in-progress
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

- [x] `components/health/meal-log-dialog.tsx` (client):
  - date picker, defaults to today, max today
  - meal type segmented control (Breakfast / Lunch / Dinner / Snack) with a smart default by local time
  - repeatable food rows using the combobox + quantity input
  - running totals footer (kcal, P, C, F, sugar, fiber)
  - notes field (max 300 chars)
  - add-row / remove-row actions; minimum one row to submit
  - "Save meal" disabled while submitting or when any row is invalid
  - success: toast, close, `router.refresh()`
- [x] Support edit mode: hydrate date, meal type, notes, and existing entries. _("Edit meal" on each meal in the entries list; an entry whose food left the catalog stays, and only its amount can change)_
- [x] Keep a local `useReducer`/state array keyed by a temporary row id. _(`crypto.randomUUID()`)_
- [x] Warn on close with unsaved rows (`Dialog` `onOpenChange` guard).
- [x] Mobile: full-height sheet-style dialog; sticky footer totals.

**Acceptance criteria**

- [x] Logging 2 rotis + dal creates one meal log and two entries.
- [x] Totals update as quantities change. _(computed on every render; not yet clicked through in a browser)_
- [x] Empty meal cannot be saved.
- [x] Meal type defaults sensibly (before 11:00 breakfast, 11–16 lunch, 16–19 snack, after 19 dinner). _(`defaultMealType`, unit-tested at each boundary)_
- [x] Closing with data prompts for confirmation. _(a "Discard this meal?" dialog; not yet clicked through)_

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

- [x] `createMealLog(input)` in `lib/health/mutations.ts`:
  - Zod parse (`mealLogSchema`)
  - verify every `foodItemId` exists and is global or owned by the user
  - recompute `quantityInBase` and every nutrient
  - `db.transaction`: insert `MealLog`, then entries
  - return the meal id
- [x] `updateMealLog(input)`:
  - verify meal ownership
  - compare rows; update/insert/delete entries
  - recompute changed rows
- [x] `deleteMealLog(id)` with ownership check.
- [x] `createFoodEntry(mealLogId, input)` and `updateFoodEntry(entryId, input)` for single-row edits.
- [x] Add `"use server"` wrappers in `app/health-actions.ts`:
  - `createMeal(formData)` / `updateMeal(formData)` / `deleteMeal(formData)` / `deleteFoodEntry(formData)` _(plus `updateFoodEntry` and `restoreFoodEntry`; the delete actions take an id, like `deleteBodyMetric`)_
  - revalidate `/health`, the active metric path, and `/health/settings/foods` if customs changed. _(one `revalidatePath("/health", "layout")` covers all three)_
- [x] Never accept `calories` or any nutrient from the request body.
- [x] Wrap failures in `HealthValidationError` and map them to a toast in the UI. _(the existing `HealthMutationError` until spec 10 adds `HealthValidationError`; failures come back as `{ ok: false, message, fieldErrors }`, which the UI shows as a toast and an inline message)_

**Acceptance criteria**

- [x] A manipulated request cannot inject calories.
- [x] A failed entry insert rolls back the meal. _(one transaction; every snapshot is computed before the first insert. Verified with a stale food id, which leaves no meal; a database failure part-way through isn't fault-injected)_
- [x] Entry rows store the exact server-computed values.
- [x] Editing a quantity updates only that entry's snapshot.
- [x] Deleting a meal removes entries via cascade.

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

- [x] `app/(workspace)/(health)/(app)/health/calories/page.tsx` (server) calls `getNutritionDetail({ metric: "calories", range })`.
- [x] `getNutritionDetail` in `lib/health/data.ts` returns totals, target, per-day series, per-meal totals, top contributors, and entries grouped by date/meal.
- [x] Create `components/health/nutrition-detail-view.tsx` with the shared layout and a metric prop.
- [x] Entry edit opens the row editor; delete asks for confirmation. _(`?entry=<id>` also opens the editor)_
- [ ] Add a "Repeat yesterday" quick action (from spec 9) when the range is today. _(deferred to spec 9, which owns the flow)_
- [x] Use `format(date, "EEE, MMM d")` section headers.

**Acceptance criteria**

- [x] Totals match the dashboard for the same range. _(the dashboard has no nutrition totals until spec 8; both read the same `FoodEntry` snapshots, and the hero, chart and table come from one set of rows)_
- [x] Target line uses the profile's `calorieTarget`.
- [x] Entries are sorted newest date → oldest, meal order → created time.
- [x] Editing/deleting refreshes the hero, chart, and table.
- [x] Works with 0, 1, and 30 days of data. _(each page fetched at 1d, 7d and 30d with a signed-in temporary user; the empty state is unit-tested)_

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

- [x] Extend the metric registry with:
  - `carbs`: `% of calories`, target 45–65% (or `carbTargetG`)
  - `sugar`: limit, warn when > 10% of calories, show "added sugar" note
  - `protein`: target g, per-kg body weight hint
  - `fat`: total + saturated fat split, % of calories
  - `fiber`: target g (14 g per 1,000 kcal)
- [x] Each page: hero, chart, top 5 contributing foods, entries table.
- [x] Sugar page adds a red band above the limit and a "biggest sugar sources" list.
- [x] Protein page adds a per-meal distribution bar (even distribution hint).
- [x] Fat page adds a saturated/unsaturated proportion bar.
- [x] Add page files under each route, all thin wrappers over `NutritionDetailView`.

**Acceptance criteria**

- [x] All five routes render with the shared component.
- [x] Each page's target comes from the profile or the RDA fallback.
- [x] Top contributors are correct (sum of food entries by nutrient).
- [x] Percent-of-calories math uses 4/4/9 kcal per gram.
- [x] Cross-navigation through the metric tabs preserves the range.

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

- [x] Add `MICRO_NUTRIENTS` to the registry _(in `lib/health/constants.ts`; US DRIs, see §6)_: sodium, potassium, calcium, iron, magnesium, zinc, vitamin A, vitamin C, vitamin D, vitamin B12, folate — with unit (mg/µg), RDA by sex and age band (25–30 default), and upper limits where relevant.
- [x] Data helper aggregates each micro from `FoodEntry` for the range.
- [x] UI:
  - coverage ring ("6 of 11 met")
  - grid of nutrient rows: current, RDA, progress bar, status chip (Low / On track / High)
  - sodium shows an upper-limit bar (over = rose)
  - "Top sources" per nutrient (optional expandable row)
- [x] Add a note that values are estimates and not medical advice.
- [x] Range totals are shown as **daily averages** for multi-day ranges.

**Acceptance criteria**

- [x] RDA values are correct for a 25–30-year-old male and female.
- [x] Coverage percentage matches the dashboard card. _(the card arrives in spec 8; it must call `microCoverage`, which this page uses)_
- [x] Sodium over-limit is visually distinct.
- [x] Missing data shows 0 with a "Low" chip, not blank.
- [x] Page is readable on mobile (stacked bars). _(built that way; not yet checked in a browser)_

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

- [x] Row actions: edit (pencil) and delete (trash) with an accessible label.
- [x] Edit opens a compact dialog (or inline popover) with quantity, unit, and meal type.
- [x] Delete uses `AlertDialog` or a confirmation dialog; after delete show an undo toast for 5 seconds (`sonner.action`).
- [x] Server actions: `updateFoodEntry`, `deleteFoodEntry`.
- [x] After mutation: `router.refresh()`; optimistic row removal is optional. _(the row hides as soon as the delete returns)_
- [x] Deleting the last entry of a meal deletes the empty meal log (or leaves an empty meal? decide: delete it). _(deleted; Undo re-creates it with the same id)_
- [x] Add bulk delete for a whole day? Out of scope; single row only in v1. _(not built)_

**Acceptance criteria**

- [x] Changing 2 rotis to 1 roti halves that row's nutrients.
- [x] Delete removes the row and updates totals.
- [x] Undo restores the exact snapshot (re-insert from the returned payload) or re-creates it server-side. _(the payload is HMAC-signed, so the browser can't change it; see §6)_
- [x] No stale totals after mutation.
- [x] Keyboard and screen-reader accessible. _(labelled icon buttons, native radios and `<details>`; not yet checked with a screen reader)_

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

- [x] `mealLogSchema`: date ≤ today, meal type enum, notes ≤ 300, 1–50 entries, unique temporary row ids.
- [x] `foodEntrySchema`: food id required, quantity 0.1–5,000, unit enum, unit compatible with food base unit, piece requires `servingSizeG`.
- [x] Server checks: food exists, visible to user, `quantityInBase ≤ 5,000`.
- [x] Duplicate protection: a debounce/idempotency key on the submit button; server ignores an identical `(mealLogId, foodItemId, quantity, unit)` inserted within 10 seconds. _(Save is disabled while pending. The server returns the existing meal when the same date, meal type and rows were saved in the last 10 s, under a per-user advisory lock, so even concurrent requests write once)_
- [x] Nutrient sanity after scaling: no negative values; calories ≤ 20,000 per entry; macros ≤ quantityInBase (can't have 200 g protein in 100 g food).
- [x] Friendly messages: "That quantity is too large", "This food is measured in ml", "Pick at least one food".
- [x] Unit tests for the schemas and the 10-second duplicate guard. _(the predicate is unit-tested; the database guard was verified against the dev DB)_

**Acceptance criteria**

- [x] Invalid quantities are rejected client-side and server-side.
- [x] Double-clicking Save does not create two meals. _(two concurrent requests gave one meal)_
- [x] A malformed payload returns field errors, not a 500.
- [x] Rules are defined once in `lib/health/validation.ts`. _(in `lib/health/schemas.ts` next to `foodItemSchema`, plus `lib/health/nutrition.ts`; spec 10 moves them to `validation.ts`)_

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

- [x] Meal create/edit/delete works end to end.
- [x] Seven nutrition detail pages render from the shared template.
- [x] Server-side nutrient computation is the only source of truth.
- [x] Micronutrient RDA page matches the dashboard coverage. _(shared `microCoverage`; the card is spec 8)_
- [x] Validation rules are centralized and tested.
- [x] Editing/deleting updates dashboard totals without a reload.

## 6. Implementation notes

1. **Nutrients are computed only on the server.** `computeEntrySnapshot` (`lib/health/nutrition.ts`) wraps spec 4's `scaleNutrients` and is the only place a `FoodEntry` snapshot is made. A meal posts food ids, quantities and units as JSON in one `entries` field, and Zod drops any other key.
   - Sanity checks after scaling: no negative values, at most 20,000 kcal, and no macro heavier than the food.
   - Sugar is clamped to carbs, and saturated + trans fat to total fat. Each clamp is logged with `console.warn`.
2. **Transactions and locking.** Each meal write is one transaction, and every snapshot is computed before the first insert. Meal writes take `pg_advisory_xact_lock(hashtext('health-meal:' || userId))`, which makes the duplicate check race-free.
   - A duplicate is the same date, meal type and `(food, quantity, unit)` rows within 10 s, judged against the database clock.
   - Single-row adds (`createFoodEntryCore`) use the spec's `(mealLogId, foodItemId, quantity, unit)` rule.
3. **Meal edits match rows by entry id.** Changed rows are recomputed, new rows inserted and missing rows deleted. Rows that didn't change keep their exact snapshot.
4. **Moving an entry.** Changing an entry's meal type moves it to that day's earliest meal of that type, creating the meal if needed. A meal left with no entries is deleted.
5. **Foods that leave the catalog.** `FoodEntry.foodItemId` becomes null and the snapshot stays. Such an entry can change its quantity, never its unit; the stored snapshot is rescaled by the quantity ratio. Its row shows "catalog item removed".
6. **Undo.**
   - `deleteFoodEntry` returns an undo token: the exact deleted snapshot plus its meal, HMAC-SHA256-signed with `BETTER_AUTH_SECRET` (`lib/health/undo-token.ts`).
   - The token is bound to the user and expires after 2 minutes; the toast offers Undo for 5 s.
   - `restoreFoodEntry` re-inserts the entry with its original id and `createdAt`, so a second Undo does nothing. If the delete removed the meal, it is re-created with its original id.
7. **Targets.** The profile target comes first.
   - Without one, the macros use spec 3's default split of the calorie target, or of 2,000 kcal when there is no calorie target. That works out to carbs 55% (in a 45–65% band), protein 30%, fat 30%, sugar 10% and fiber 14 g per 1,000 kcal.
   - Calories have no fallback.
   - Defaults are labelled "Default · set yours in Settings".
8. **Micronutrient references are the US Dietary Reference Intakes** (NIH ODS / National Academies): the RDA, or the AI for sodium and potassium.
   - Age bands are 14–18, 19–30, 31–50, 51–70 and 71+. The default band is 19–30, and under-14s use 14–18.
   - Sex "other" takes the higher of the male and female RDAs.
   - Upper limits are kept only where they apply to food: the sodium CDRR of 2,300 mg, and calcium, iron, zinc, vitamin C and vitamin D. The magnesium, folate and preformed vitamin A ULs cover supplements only, so they are left out.
   - Status: Low below the RDA, On track from the RDA to the UL, High above the UL. "Met" means On track.
   - Pregnancy, lactation and athlete adjustments are out of scope.
9. **One set of rows per page.** Each page loads its range's entries once (`getNutritionEntries`), and `summarizeNutrition` derives the totals, zero-filled daily series, per-meal totals and grouped list from those rows. The hero, chart and table therefore always agree.
   - Ranges of 14 days or more also fetch the 6 days before the range, so the 7-day average never covers a partial window.
10. **Deep links.**
    - `?add=food` opens the composer, and closing it removes the parameter while keeping the range.
    - `?entry=<id>` opens that entry's editor when the entry is in the range.
    - The metric tabs already carried the range.
11. **Deferred to other specs:**
    - "Repeat yesterday" (spec 9)
    - `HealthAddButton` and the dashboard chooser (spec 9)
    - the dashboard's nutrition totals and Micros card (spec 8), which must reuse `summarizeNutrition` and `microCoverage`
    - `HealthValidationError` and `validation.ts` (spec 10)
12. **No migration.** Spec 1's `MealLog` and `FoodEntry` tables already had every column this spec needs.
13. **Food browser (added on this branch, outside the spec's checklist).** Settings → Food catalog → All foods (`/health/settings/foods/all`) lists every food the user can log: the global catalog plus their custom foods.
    - Search is a substring match on `searchText`, so names, brands and aliases all match. Filters cover category and scope (All / Catalog / My foods), with 50 foods per page.
    - `?food=<id>` opens the food's full breakdown, per 100 g/ml or per serving: energy and its macro split, macros, and the 11 micros as a % of the user's DRI. Sodium is shown against its 2,300 mg limit.
    - `getFoodDetail` returns null for another user's custom food.

### Verified

- `npm test` (172 tests: 32 new in `nutrition.test.ts`, 2 in `undo-token.test.ts`, 9 new schema tests), `npx tsc --noEmit`, `npm run lint` (only the existing warning in `team-management-view.tsx`) and `npm run build` pass.
- Against the dev DB, a script ran the mutation core with a temporary user signed up through the dev server, plus a second user. Both were deleted afterwards and the cascade checked: 48/48 checks passed.
  - 2 rotis + dal created one meal and two entries; 2 rotis = 2 × serving size.
  - Injected `calories: 99999` was ignored; micronutrients were snapshotted.
  - A repeated submit and two concurrent submits each wrote one meal.
  - A stale food id and an ml food logged in grams were rejected, and no meal row was left.
  - 2 rotis → 1 halved that row only; a meal edit recomputed only the changed row.
  - Moving an entry to dinner created that meal; deleting its only entry removed it; Undo restored the same id and snapshot, and a second Undo did nothing.
  - Another user couldn't edit or delete the entries or the meal.
  - A custom food deleted from the catalog kept its snapshot, and doubling its quantity doubled its values.
  - Deleting a meal cascaded its entries.
  - All seven pages returned 200 at 1d, 7d and 30d with a real session and showed their sections. Calories showed the profile's 2,200 kcal target and the "catalog item removed" hint, and the dashboard still rendered.
- The food browser was checked against the dev server with a temporary user: 15/15 checks passed. They covered search including aliases, category and scope filters, page clamping, the `?food=` detail payload, and that another user's custom food is hidden from the list, from search and from `?food=`.
- Still to click through in a browser during review:
  - composer keyboard use, row add/remove and the "2×" badge
  - the discard prompt
  - the row editor and Undo toast
  - `?add=food` / `?entry=` opening dialogs
  - chart rendering and the mobile layouts
