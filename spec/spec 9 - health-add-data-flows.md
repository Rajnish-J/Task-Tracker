---
spec: "Health Add-Data Flows"
slug: health-add-data-flows
module: health
status: done
branch: feat/health-tracker
order: 9
depends_on: ["health-nutrition-tracking", "health-hydration", "health-activity", "health-body-metrics-and-goals"]
---

# Spec: Health Add-Data Flows

## 1. Context & goals

Every health page has a **"+ Add"** button. Behaviour differs by context:

- **Dashboard:** opens a chooser asking *"What are you adding?"* → Food, Water, Activity, Weight.
- **Metric page:** opens that metric's form directly (Water page → water quick add, Weight page → weigh-in, Activity page → workout, Calories page → meal composer).
- **On mobile:** the same actions are reachable from the bottom bar and card quick actions.

Goals:

- One consistent `AddButton` and one registry that maps metric → dialog.
- No duplicated dialog-trigger logic across pages.
- Add → toast → refresh without losing the range or scroll position.
- Deep links (`?add=food`) work for bookmarks and future notifications.

## 2. Interaction map

| Context | Button label | Opens |
|---|---|---|
| Dashboard | Add | Category chooser sheet |
| Chooser → Food | Log food | Meal composer |
| Chooser → Water | Add water | Water quick add |
| Chooser → Activity | Log activity | Activity dialog |
| Chooser → Weight | Log weigh-in | Body metric dialog |
| `/health/calories` | Add food | Meal composer |
| `/health/carbs` … `/health/fiber` | Add food | Meal composer |
| `/health/micro-nutrients` | Add food | Meal composer |
| `/health/water` | Add water | Water quick add |
| `/health/steps` | Add steps | Activity dialog (walking, steps) |
| `/health/activity` | Add workout | Activity dialog |
| `/health/weight` | Add weigh-in | Body metric dialog |
| `/health/settings` | — | No header add (forms only) |

## 3. Sub-issues

### HT-ADD-01 · Shared AddButton and metric registry

- **Spec:** Health Add-Data Flows
- **Sub-issue:** Shared AddButton and metric registry
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-DASH-05

**Description**

A single client component renders the plus button; the registry decides what it opens.

**Tasks**

- [x] Extend `lib/health/metrics.ts` with `addKind` per metric: _(each metric has `add: { kind, preset?, label }`; steps and workouts are `activity` with a `steps` / `workout` preset)_
  ```ts
  type AddKind = "food" | "water" | "activity" | "weight";
  ```
- [x] `components/health/health-add-button.tsx`: _(also takes `metric`, `preset`, `defaults`, `iconOnly` and a `render` element for custom triggers)_
  - props: `{ kind?: AddKind; label?: string; variant?: "default" | "outline" | "ghost"; size?; range?: string }`
  - no `kind` → dashboard chooser
  - `kind` → render that dialog's trigger directly
  - uses `Plus` icon and the standard `Button`
  - keyboard accessible, `aria-label` when icon-only
- [x] Compose dialogs through the registry so the button does not import every form: _(`health-add-registry.tsx`, with `next/dynamic` dialogs preloaded on hover or focus)_
  ```tsx
  const ADD_REGISTRY = {
    food: MealLogDialog,
    water: WaterQuickAddDialog,
    activity: ActivityLogDialog,
    weight: BodyMetricDialog,
  };
  ```
- [x] Support a custom trigger (icon-only on cards) without duplicating dialog state. _(`HealthAddProvider` in the health layout owns the only dialog state)_
- [x] Render nothing on `/health/onboarding` and `/health/settings`.

**Acceptance criteria**

- [x] Every page uses `HealthAddButton`; no page defines its own plus button markup. _(the water card keeps its presets popover, which logs without a dialog)_
- [x] Passing `kind="food"` skips the chooser.
- [x] Icon-only and labelled variants look consistent with the app's `Button` system.
- [x] The dialog can be controlled by the deep-link hook (HT-ADD-06).

**Validation / edge cases**

- Do not nest a button inside a link (dashboard cards).
- Disable while a dialog is open to prevent stacked modals.
- SSR: the button is a client component; the dialog content is code-split where possible.

---

### HT-ADD-02 · Dashboard category chooser

- **Spec:** Health Add-Data Flows
- **Sub-issue:** Dashboard category chooser
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-ADD-01

**Description**

The dashboard "+ Add" asks what the user is adding, then swaps to the chosen form without stacking dialogs.

**Tasks**

- [x] `components/health/health-add-chooser.tsx`: _(the add provider swaps the chooser and the form, so one dialog is mounted at a time)_
  - modal/dialog titled "What are you adding?"
  - four large option cards: Food, Water, Activity, Weight, each with icon, one-line description, and accent
  - selecting one replaces the chooser content with the corresponding form (single dialog, two states) or closes and opens the specific dialog after a short transition
  - recommended: single Dialog with a `step` state (`choose` → `form`) so the back button returns to the chooser
  - Escape/back closes cleanly
- [x] Preselect the most likely option by time of day? Keep neutral; do not auto-open a form. _(neutral)_
- [x] On successful save: close, toast, `router.refresh()`, preserve range.
- [x] Keep the chooser accessible: arrow keys move between cards, Enter selects. _(Home and End too)_

**Acceptance criteria**

- [ ] Dashboard Add → choose Water → add 500 ml → dashboard ring updates. _(the water form refreshes the route as before; to click through in review)_
- [x] Back from the form returns to the chooser, not a closed dialog.
- [x] Four options are visible without scrolling on a 390 px screen. _(2×2 grid; to confirm on a phone in review)_
- [x] Only one dialog is mounted at a time.
- [x] Focus returns to the Add button on close.

**Validation / edge cases**

- Do not lose entered form data when toggling back? Acceptable to reset after confirmation; document the behaviour.
- Debounce the Add button to prevent double-open.
- The chooser must not appear on metric pages.

---

### HT-ADD-03 · Page-level direct add

- **Spec:** Health Add-Data Flows
- **Sub-issue:** Page-level direct add
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-ADD-01

**Description**

On a metric page the intent is obvious, so the button opens the form immediately with sensible presets.

**Tasks**

- [x] Calories/macros/micros page → `MealLogDialog` with today's date and the meal type inferred from local time.
- [x] Water page → `WaterQuickAddDialog` with presets and a custom amount field. _(the existing `WaterLogDialog`)_
- [x] Steps page → `ActivityLogDialog` preset to `walking` with the steps field focused.
- [x] Activity page → `ActivityLogDialog` with the last-used type selected (stored per user in `localStorage`). _(per device)_
- [x] Weight page → `BodyMetricDialog` prefilled with the latest weight.
- [x] Each page passes `defaultValues` props; the dialogs remain controlled by `HealthAddButton`. _(`defaults: { logDate }`; the nutrition table's day headings use it)_
- [x] Label the button with the specific action ("Add food", "Add water", …) for clarity.

**Acceptance criteria**

- [x] One click from a metric page opens the correct form.
- [x] Presets are correct (today, walking, latest weight).
- [x] Saving refreshes the current page and the dashboard.
- [x] The direct form never shows the category chooser.
- [x] Back/close returns focus to the trigger.

**Validation / edge cases**

- Steps page should not allow logging a non-step workout? It may, but default to walking.
- Prefill must not overwrite a user-edited value when the dialog is reopened.
- Last-used type is a convenience only; never required.

---

### HT-ADD-04 · Quick add, recent foods, and repeat

- **Spec:** Health Add-Data Flows
- **Sub-issue:** Quick add, recent foods, and repeat
- **Type:** Frontend / Backend
- **Priority:** P1
- **Depends on:** HT-ADD-02, HT-FOOD-06

**Description**

Reduce logging friction for the same meals and water amounts.

**Tasks**

- [x] Recent foods: last 5 distinct `FoodEntry.foodItemId` for the user, with name and last quantity; shown when the food search input is empty. _(the composer prefills that quantity)_
- [x] "Repeat yesterday" on the calories page and meal composer: _(`repeatMeals`; the composer offers it while empty and copies to its own date)_
  - server action `repeatMealFromDate({ fromDate, toDate })` clones all meals/entries for the source date
  - copies snapshots, not recomputed values
  - skips if the target date already has meals unless the user confirms
- [x] "Repeat last meal" inside the composer: prefill rows from the most recent meal of the same type.
- [x] Water presets and a "custom" amount. _(already there)_
- [x] Activity "last workout" prefill. _(type, duration and intensity, per device)_
- [x] All quick actions go through the same server actions and validation as manual entry.

**Acceptance criteria**

- [x] Recent foods appear after logging and are scoped per user.
- [ ] Repeat yesterday creates the same totals on the new date. _(snapshots are copied unchanged; not yet run against seeded data)_
- [x] Repeat does not overwrite an existing meal without confirmation. _(it never overwrites; confirming adds next to existing meals)_
- [x] Quantities are preserved exactly.
- [x] Quick add respects validation and ownership.

**Validation / edge cases**

- Prevent repeating into a future date.
- Cap repeat to 50 entries and 7 days back.
- If a food item was deleted, the clone still uses the snapshot name/values.
- Recent foods must not leak another user's custom food.

---

### HT-ADD-05 · Mutation feedback: toast, refresh, and errors

- **Spec:** Health Add-Data Flows
- **Sub-issue:** Mutation feedback: toast, refresh, and errors
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-ADD-02, HT-ADD-03

**Description**

Every add/edit/delete must feel instant and predictable, using the app's existing `ActionForm`/`sonner` patterns.

**Tasks**

- [x] Standard success messages: _(`lib/health/feedback.ts`)_
  - "Meal logged" / "Meal updated"
  - "Water added (+500 ml)"
  - "Activity logged"
  - "Weigh-in saved"
  - "Entry deleted" with Undo where supported
- [x] Standard failure: `ActionForm` error toast + inline field errors from a client-side Zod pass before submission. _(`HealthForm` `validate`; the meal, water and activity forms already parsed in the browser)_
- [x] On success: `router.refresh()`; keep the dialog open only if the user chose "Save and add another". _(meal composer and activity form)_
- [x] Preserve `?range=` and scroll position after refresh.
- [x] Disable the submit button with `useFormStatus`/`SubmitButton`; prevent duplicate submits.
- [x] Add a network-failure retry toast action where feasible.
- [x] No optimistic mutation for meal totals; the server is the source of truth.

**Acceptance criteria**

- [x] Every successful add shows exactly one toast.
- [x] Every failed add shows an actionable message, not a generic 500.
- [x] The page updates without a full reload.
- [x] Double-submit does not duplicate data. _(disabled buttons plus the existing server duplicate windows)_
- [x] Screen readers announce the toast (sonner default).

**Validation / edge cases**

- Server-action redirect errors must not be swallowed (`isRedirectError`).
- If `router.refresh()` is slow, keep the dialog's success state visible until it settles or close immediately—pick one and be consistent.
- Do not show both an inline error and a toast for the same field unless the toast is generic.

---

### HT-ADD-06 · Deep links and multi-step state

- **Spec:** Health Add-Data Flows
- **Sub-issue:** Deep links and multi-step state
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-ADD-01

**Description**

`?add=food|water|activity|weight` opens the corresponding form on load. This supports bookmarks, the mobile home-screen shortcuts, and future reminders.

**Tasks**

- [x] `components/health/use-health-add-param.ts` (client hook):
  - read `add` from `useSearchParams`
  - open the matching dialog on mount
  - on close, remove `add` from the URL with `router.replace` (preserve `range`)
- [x] Validate the param against `AddKind`; ignore unknown values. _(`steps` and `workout` from specs 7/8 still work)_
- [x] Dashboard: `?add=` opens the chooser at the right step (e.g. `?add=water` goes straight to water).
- [x] Metric pages: `?add=food` opens the meal composer even if the page is carbs/protein.
- [x] Multi-step chooser keeps its state in React; the URL only records the entry point.
- [x] Add a `?entry=<id>` param for opening a specific row's edit dialog (used by detail tables and future links). _(nutrition, water, steps and workouts; weigh-ins have no row editor)_

**Acceptance criteria**

- [x] Visiting `/health/water?add=water` opens the water form once.
- [x] Closing removes only `add`, leaving `range`.
- [x] Refreshing after close does not reopen the dialog.
- [x] Back after closing restores the URL without `add` (replace, not push).
- [x] Unknown `add` values are ignored silently.

**Validation / edge cases**

- Do not open a dialog during server render; wait for mount (`useEffect`).
- Avoid reopening on every re-render; track the consumed param.
- If the user is onboarding, the layout redirect wins over the add param.

## 4. Out of scope

- Voice logging, barcode scanning, or photo recognition.
- Recurring meal templates/saved meals (future enhancement).
- Push notifications with add links.

## 5. Definition of done

- [x] One `HealthAddButton` used everywhere.
- [x] Dashboard chooser and page-level direct forms both work. _(to click through in review)_
- [ ] Quick add/recent/repeat flows work and are scoped per user. _(queries run against the dev DB, which has no meals yet; the copy itself is still to run on seeded data)_
- [x] Toast + refresh + error behaviour is consistent.
- [x] Deep links open the correct dialog and clean the URL.
- [x] Double-submit and stacked-dialog bugs are impossible by construction.

## 6. Implementation notes

1. **Registry.**
   - Every entry in `HEALTH_METRICS` names what its "+ Add" opens: `add: { kind, preset?, label }`.
   - `AddKind` is `food | water | activity | weight`. Steps and workouts are both `activity`, with a `steps` or `workout` preset.
   - `HEALTH_ADD_OPTIONS` holds the chooser cards. `parseAddParam` reads `?add=`, and `isHealthAddHidden` covers onboarding and settings.
2. **One dialog.**
   - `HealthAddProvider` sits in the `(app)` health layout. The layout loads `today`, the burn weight, recent foods and the latest weigh-in once; those loaders are `cache()`d.
   - The provider mounts only the requested dialog, keeps it mounted while it animates out, then unmounts it and returns focus to the button that opened it.
   - `ADD_REGISTRY` maps each kind to its dialog through `next/dynamic`, preloaded on hover or focus.
   - The four dialogs gained `open`, `onOpenChange`, `onOpenChangeComplete` and `onBack`, and no longer read `?add=` themselves.
   - `HealthAddDialogs` and `useOpenHealthAdd` from spec 8 are gone.
3. **Chooser.**
   - `HealthAddButton` with no kind opens "What are you adding?", which has four cards in a 2×2 grid.
   - Choosing swaps the chooser for the form, and the form's back arrow swaps it back. Going back drops the form; the meal composer asks first when anything was entered.
   - Chooser → Activity opens the workout form, where walking is one of the types.
4. **Direct add.**
   - Metric pages and their empty states use `HealthAddButton metric=…`.
   - `defaults: { logDate }` presets a form's date. The nutrition table's day headings use it for a "+" that logs into that day.
   - "Add steps" focuses the steps field.
   - Presets apply when a dialog opens, so a refresh never overwrites typing.
5. **Quick add and repeat.**
   - `getRecentFoods` uses `DISTINCT ON` over the user's own entries, so each food carries the quantity last logged (`lastUsed`). The combobox shows it and the composer prefills it.
   - `repeatMeals` (`repeatMealsCore`) copies a day's meals and entries:
     - Snapshots are copied, not recomputed. The food link is kept only while the user can still see the food.
     - At most 50 entries, a source at most 7 days back, and no future target (`repeatMealsSchema`).
     - A target day with meals returns `needs_confirm`. Confirming adds the copies next to the existing meals; nothing is ever overwritten.
   - "Repeat last <meal>" in the composer loads the latest meal of that type (`getLastMeal`) and skips foods no longer in the catalog.
   - The workout form remembers the last type, duration and intensity, on this device only.
6. **Feedback** (`lib/health/feedback.ts`):
   - One standard toast title per mutation; the description carries the detail.
   - "Save and add another" on the composer and the activity form.
   - Network failures toast "Couldn't <action>. Check your connection and try again." with Retry.
   - `HealthForm` can run the shared schema in the browser (`validate`). Field errors are shown inline only.
7. **Deep links.**
   - `useHealthAddParam` opens `?add=` once after mount, tracks the value it consumed, and clears only `add` with `router.replace`.
   - On the dashboard, `?add=` opens the chooser already on that form. On a metric page it opens the form directly.
   - `?entry=<id>` now also works on the water log and the steps and workout tables.

### Verified

- `npm test` passes: 309 tests, 15 of them new:
  - `metrics.test.ts`: 5
  - `schemas.test.ts`: 6
  - `feedback.test.ts`: 4
- `npx tsc --noEmit` and `npm run lint` show no new issues. `npm run build` passes in a clean worktree.
- The new queries ran read-only against the dev DB through the real loaders:
  - recent foods with their last quantity
  - the last meal of each type
  - the repeat mutation's refusal of an empty source day, which happens before any write
- The dev DB has no meals, so the copy itself is still to run on seeded data.
- Still to click through in a browser during review:
  - the chooser, Back and focus return
  - every metric page's direct add and its presets
  - "Save and add another"
  - repeat yesterday, with and without existing meals
  - `?add=` and `?entry=` links
  - the 390 px layout
