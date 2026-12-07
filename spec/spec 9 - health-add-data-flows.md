---
spec: "Health Add-Data Flows"
slug: health-add-data-flows
module: health
status: draft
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

- [ ] Extend `lib/health/metrics.ts` with `addKind` per metric:
  ```ts
  type AddKind = "food" | "water" | "activity" | "weight";
  ```
- [ ] `components/health/health-add-button.tsx`:
  - props: `{ kind?: AddKind; label?: string; variant?: "default" | "outline" | "ghost"; size?; range?: string }`
  - no `kind` → dashboard chooser
  - `kind` → render that dialog's trigger directly
  - uses `Plus` icon and the standard `Button`
  - keyboard accessible, `aria-label` when icon-only
- [ ] Compose dialogs through the registry so the button does not import every form:
  ```tsx
  const ADD_REGISTRY = {
    food: MealLogDialog,
    water: WaterQuickAddDialog,
    activity: ActivityLogDialog,
    weight: BodyMetricDialog,
  };
  ```
- [ ] Support a custom trigger (icon-only on cards) without duplicating dialog state.
- [ ] Render nothing on `/health/onboarding` and `/health/settings`.

**Acceptance criteria**

- [ ] Every page uses `HealthAddButton`; no page defines its own plus button markup.
- [ ] Passing `kind="food"` skips the chooser.
- [ ] Icon-only and labelled variants look consistent with the app's `Button` system.
- [ ] The dialog can be controlled by the deep-link hook (HT-ADD-06).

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

- [ ] `components/health/health-add-chooser.tsx`:
  - modal/dialog titled "What are you adding?"
  - four large option cards: Food, Water, Activity, Weight, each with icon, one-line description, and accent
  - selecting one replaces the chooser content with the corresponding form (single dialog, two states) or closes and opens the specific dialog after a short transition
  - recommended: single Dialog with a `step` state (`choose` → `form`) so the back button returns to the chooser
  - Escape/back closes cleanly
- [ ] Preselect the most likely option by time of day? Keep neutral; do not auto-open a form.
- [ ] On successful save: close, toast, `router.refresh()`, preserve range.
- [ ] Keep the chooser accessible: arrow keys move between cards, Enter selects.

**Acceptance criteria**

- [ ] Dashboard Add → choose Water → add 500 ml → dashboard ring updates.
- [ ] Back from the form returns to the chooser, not a closed dialog.
- [ ] Four options are visible without scrolling on a 390 px screen.
- [ ] Only one dialog is mounted at a time.
- [ ] Focus returns to the Add button on close.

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

- [ ] Calories/macros/micros page → `MealLogDialog` with today's date and the meal type inferred from local time.
- [ ] Water page → `WaterQuickAddDialog` with presets and a custom amount field.
- [ ] Steps page → `ActivityLogDialog` preset to `walking` with the steps field focused.
- [ ] Activity page → `ActivityLogDialog` with the last-used type selected (stored per user in `localStorage`).
- [ ] Weight page → `BodyMetricDialog` prefilled with the latest weight.
- [ ] Each page passes `defaultValues` props; the dialogs remain controlled by `HealthAddButton`.
- [ ] Label the button with the specific action ("Add food", "Add water", …) for clarity.

**Acceptance criteria**

- [ ] One click from a metric page opens the correct form.
- [ ] Presets are correct (today, walking, latest weight).
- [ ] Saving refreshes the current page and the dashboard.
- [ ] The direct form never shows the category chooser.
- [ ] Back/close returns focus to the trigger.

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

- [ ] Recent foods: last 5 distinct `FoodEntry.foodItemId` for the user, with name and last quantity; shown when the food search input is empty.
- [ ] "Repeat yesterday" on the calories page and meal composer:
  - server action `repeatMealFromDate({ fromDate, toDate })` clones all meals/entries for the source date
  - copies snapshots, not recomputed values
  - skips if the target date already has meals unless the user confirms
- [ ] "Repeat last meal" inside the composer: prefill rows from the most recent meal of the same type.
- [ ] Water presets and a "custom" amount.
- [ ] Activity "last workout" prefill.
- [ ] All quick actions go through the same server actions and validation as manual entry.

**Acceptance criteria**

- [ ] Recent foods appear after logging and are scoped per user.
- [ ] Repeat yesterday creates the same totals on the new date.
- [ ] Repeat does not overwrite an existing meal without confirmation.
- [ ] Quantities are preserved exactly.
- [ ] Quick add respects validation and ownership.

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

- [ ] Standard success messages:
  - "Meal logged" / "Meal updated"
  - "Water added (+500 ml)"
  - "Activity logged"
  - "Weigh-in saved"
  - "Entry deleted" with Undo where supported
- [ ] Standard failure: `ActionForm` error toast + inline field errors from a client-side Zod pass before submission.
- [ ] On success: `router.refresh()`; keep the dialog open only if the user chose "Save and add another".
- [ ] Preserve `?range=` and scroll position after refresh.
- [ ] Disable the submit button with `useFormStatus`/`SubmitButton`; prevent duplicate submits.
- [ ] Add a network-failure retry toast action where feasible.
- [ ] No optimistic mutation for meal totals; the server is the source of truth.

**Acceptance criteria**

- [ ] Every successful add shows exactly one toast.
- [ ] Every failed add shows an actionable message, not a generic 500.
- [ ] The page updates without a full reload.
- [ ] Double-submit does not duplicate data.
- [ ] Screen readers announce the toast (sonner default).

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

- [ ] `components/health/use-health-add-param.ts` (client hook):
  - read `add` from `useSearchParams`
  - open the matching dialog on mount
  - on close, remove `add` from the URL with `router.replace` (preserve `range`)
- [ ] Validate the param against `AddKind`; ignore unknown values.
- [ ] Dashboard: `?add=` opens the chooser at the right step (e.g. `?add=water` goes straight to water).
- [ ] Metric pages: `?add=food` opens the meal composer even if the page is carbs/protein.
- [ ] Multi-step chooser keeps its state in React; the URL only records the entry point.
- [ ] Add a `?entry=<id>` param for opening a specific row's edit dialog (used by detail tables and future links).

**Acceptance criteria**

- [ ] Visiting `/health/water?add=water` opens the water form once.
- [ ] Closing removes only `add`, leaving `range`.
- [ ] Refreshing after close does not reopen the dialog.
- [ ] Back after closing restores the URL without `add` (replace, not push).
- [ ] Unknown `add` values are ignored silently.

**Validation / edge cases**

- Do not open a dialog during server render; wait for mount (`useEffect`).
- Avoid reopening on every re-render; track the consumed param.
- If the user is onboarding, the layout redirect wins over the add param.

## 4. Out of scope

- Voice logging, barcode scanning, or photo recognition.
- Recurring meal templates/saved meals (future enhancement).
- Push notifications with add links.

## 5. Definition of done

- [ ] One `HealthAddButton` used everywhere.
- [ ] Dashboard chooser and page-level direct forms both work.
- [ ] Quick add/recent/repeat flows work and are scoped per user.
- [ ] Toast + refresh + error behaviour is consistent.
- [ ] Deep links open the correct dialog and clean the URL.
- [ ] Double-submit and stacked-dialog bugs are impossible by construction.
