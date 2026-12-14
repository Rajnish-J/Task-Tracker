---
spec: "Health Hydration Tracking"
slug: health-hydration
module: health
status: done
branch: feat/health-tracker
order: 6
depends_on: ["health-dashboard", "health-body-metrics-and-goals"]
---

# Spec: Health Hydration Tracking

## 1. Context & goals

Water intake is the lowest-friction log in the app: one tap should record a preset amount, and the dashboard card should visibly move toward the daily goal.

Goals:

- Log water in 1–2 taps from the dashboard or the water page.
- Show today's total vs the profile target and a 30-day trend.
- Make mistakes reversible (undo toast).
- Never let accidental double-taps inflate the total.

## 2. UX outline

```
/health/water
  Header: Water · range filter · [+ Add water]
  Hero: today total (or range total), target, progress ring, remaining
  Quick presets: 250 ml · 500 ml · 750 ml · 1 L
  Chart: daily ml bars vs target line
  Today's log: time, amount, edit/delete
  History table: date, total, goal met
```

## 3. Sub-issues

### HT-WATER-01 · Water server actions and presets

- **Spec:** Health Hydration Tracking
- **Sub-issue:** Water server actions and presets
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-DB-05

**Description**

Small, focused mutations in `lib/health/mutations.ts` plus server-action wrappers.

**Tasks**

- [x] `addWater({ amountMl, logDate? })`:
  - Zod parse, default `logDate` to today, reject future dates
  - insert a `WaterLog` row owned by the current user
  - return the created row id
- [x] `updateWater({ id, amountMl })` and `deleteWater({ id })` with ownership checks. _(`deleteWater` takes an id, like `deleteBodyMetric`)_
- [x] `getWaterDay(date)` returning entries + total; `getWaterTrend(range)` returning per-day totals. _(one loader, `getWaterLogs(from, to)`, plus the pure `summarizeWater`; see §6)_
- [x] `app/health-actions.ts` wrappers: `addWater`, `updateWater`, `deleteWater`, each revalidating `/health`, `/health/water`, and the dashboard. _(one `revalidatePath("/health", "layout")` covers all three; plus `restoreWater` for undo)_
- [x] Presets in `lib/health/constants.ts`: `[250, 500, 750, 1000]`. _(`WATER_PRESETS_ML`)_
- [x] Support a `source` field? Not in v1; keep the table minimal. _(not added)_

**Acceptance criteria**

- [x] Adding 500 ml creates one row and returns its id.
- [x] Editing changes only the amount.
- [x] Deleting removes only the current user's row.
- [x] Future dates are rejected.
- [x] Unauthenticated calls fail. _(`getCurrentUserId()` redirects to /login)_

**Validation / edge cases**

- 1–5,000 ml per entry.
- A daily total above 10,000 ml is allowed but the UI shows a warning; above 15,000 ml is rejected by a business rule.
- Do not aggregate on write; keep individual events for undo/history.

---

### HT-WATER-02 · Dashboard card and goal ring

- **Spec:** Health Hydration Tracking
- **Sub-issue:** Dashboard card and goal ring
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-WATER-01, HT-DASH-03

**Description**

The dashboard Water card is both a status display and a quick-add control.

**Tasks**

- [x] Card shows total for the range, daily average for multi-day ranges, target, progress ring, and "x ml left".
- [x] Clicking the card body navigates to `/health/water?range=…`.
- [x] A `+` icon button inside the card opens the water quick-add popover with presets (this is the only add control allowed inside a link card; use a non-nested layout: card is a div with separate link and button zones).
- [x] After quick add: toast ("+500 ml"), optimistic ring increment is optional, `router.refresh()` is required. _(no optimistic increment)_
- [x] On the water page, the same presets appear as large buttons.

**Acceptance criteria**

- [x] One tap adds a preset and updates the ring. _(not yet clicked through in a browser)_
- [x] The card click and the plus button do not trigger each other. _(siblings, not nested; not yet clicked through)_
- [x] Ring caps visually at 100% but text shows e.g. `112%`.
- [x] Works with a null target (falls back to 3,000 ml and shows "default goal"). _(`waterTarget`, unit-tested)_

**Validation / edge cases**

- Disable the plus button while a request is in flight to prevent double taps.
- The card must remain keyboard-operable with two separate tab stops.
- Multi-day ranges show the average, not the range total, as the primary value.

---

### HT-WATER-03 · Water detail page

- **Spec:** Health Hydration Tracking
- **Sub-issue:** Water detail page
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-WATER-01

**Description**

`/health/water` gives the full picture for the selected range.

**Tasks**

- [x] Server page loads `getWaterDetail(range)`: _(`getWaterLogs` + `summarizeWater`)_
  - per-day totals and target
  - today's entries (time, amount)
  - history rows (date, total, % of goal)
- [x] `components/health/water-detail-view.tsx`:
  - hero with progress ring
  - preset buttons (250/500/750/1000)
  - custom amount input (ml) in a small popover
  - daily bar chart with target line
  - today's log list with edit/delete
  - history table with a "goal met" badge
- [x] Add button in the header opens the same quick-add dialog. _(`WaterLogDialog`: date, presets, custom amount; `?add=water` opens it)_
- [x] Empty state: "No water logged yet" + presets.

**Acceptance criteria**

- [x] Totals match the dashboard card for the same range. _(both summarise the same rows; checked at 1d, 7d and 30d)_
- [x] Presets add instantly and the list updates.
- [x] Editing an entry updates the day total and chart.
- [x] Deleting shows an undo toast.
- [x] 1-day and 30-day ranges both render correctly.

**Validation / edge cases**

- Events are ordered by `loggedAt`, then id.
- A day with no rows shows 0, not a gap in the chart.
- Use the calendar date, not the timestamp, to group.

---

### HT-WATER-04 · Hydration validation and undo

- **Spec:** Health Hydration Tracking
- **Sub-issue:** Hydration validation and undo
- **Type:** Backend / Frontend
- **Priority:** P1
- **Depends on:** HT-WATER-01, HT-WATER-03

**Description**

Keep the happy path fast while protecting against duplicates and mistakes.

**Tasks**

- [x] Zod schema: `amountMl` integer 1–5,000; `logDate` ISO date not in the future; `id` cuid. _(`addWaterSchema`, `updateWaterSchema`; ids use the shared `idField`)_
- [x] Business rule: if today's total + new amount > 15,000, reject with "That would exceed the daily safe limit". _(for the drink's own day; also on edit and restore)_
- [x] Above 10,000 ml: allow but return a warning flag the UI shows as a toast.
- [x] Idempotency: disable submit for 1 second and ignore a second identical request from the same user within 1.5 s.
- [x] Undo: delete toast action calls `deleteWater(id)`, refreshes, and shows "Removed". _(the add toast's Undo; the delete toast's Undo restores via `restoreWater`)_
- [x] Custom amount: numeric only, step 50, no decimals. _(`customWaterAmountSchema`, a UI rule; the server takes any whole 1–5,000 ml)_
- [x] Unit tests for the daily cap and the idempotency helper.

**Acceptance criteria**

- [x] Double-clicking a preset adds only one row. _(verified on the server with sequential and concurrent repeats; not yet clicked through)_
- [x] 15,001 ml/day is rejected with a clear message.
- [x] Undo restores the previous total.
- [x] Negative, zero, and text inputs are rejected in the UI and server.

**Validation / edge cases**

- Hydration goals are not medical advice; the copy stays neutral.
- Allow logging water for yesterday (backfill), not for tomorrow.
- The daily cap is evaluated server-side only.

## 4. Out of scope

- Reminder notifications/push.
- Beverage-specific hydration factors (coffee/tea count as water in v1).
- Integration with wearable water trackers.

## 5. Definition of done

- [x] Add/edit/delete/undo works from dashboard and water page. _(the dashboard card adds; edit and delete live on the water page)_
- [x] Goal ring and presets behave correctly for every range.
- [x] Validation and daily cap enforced server-side.
- [x] Detail page matches dashboard totals.
- [x] Empty and loading states covered. _(empty log state; loading uses the existing `/health` `loading.tsx`)_

## 6. Implementation notes

1. **No migration.** Spec 1's `WaterLog` table (`amountMl` CHECK 1–5,000, index on `(userId, logDate)`) already had every column this spec needs. One row per drink; nothing is aggregated on write.
2. **Rules live in `HEALTH_LIMITS.water` and `lib/health/water.ts`.**
   - Each drink is a whole 1–5,000 ml.
   - `dailyCapCheck` lets a day pass 10,000 ml with a warning and rejects a write that would take it past 15,000 ml. It runs for the drink's own day (so a backfill is checked against that day), on add, edit and restore, and only on the server.
   - The custom amount and edit inputs also require steps of 50 ml. That is a UI rule; the server accepts any whole amount.
   - Copy stays neutral: the page notes that targets are a general guide, not medical advice.
3. **Locking and duplicates.** Every water write takes `pg_advisory_xact_lock(hashtext('health-water:' || userId))`, so two adds can't both pass the cap.
   - A second add with the same day and amount within 1.5 s returns the first row (`duplicate: true`) and writes nothing.
   - The window is timed with `clock_timestamp()`: the insert stamps `createdAt` with it and the check compares against it. Postgres `now()` is the transaction's start time, so with `now()` the first request's whole transaction counted towards the window. Against the remote dev DB, where a transaction takes 1.5–2.3 s, that missed sequential repeats.
   - The client also ignores taps while a request is in flight and for 1 s after each submit.
4. **One loader, one summary.** `getWaterLogs(from, to)` loads the range's drinks (by `loggedAt`, then id), and the pure `summarizeWater` derives everything else from them: the total, the daily average, a zero-filled daily series, the log grouped by calendar `logDate`, and history rows with % of goal. The water page and the dashboard card both use it, so their totals always agree. This replaces the separate `getWaterDay` / `getWaterTrend` / `getWaterDetail`.
5. **Target.** The profile's `waterTargetMl`. Without a profile it is 3,000 ml, labelled "default goal" on the card and "Default · set yours in Settings" in the hero.
6. **Dashboard card.** `WaterSummaryCard` is a `div` holding two siblings: a `Link` body to `/health/water` for the same range, and a `+` button that opens the preset popover. Spec 8's card grid (HT-DASH-03) doesn't exist yet, so the card sits in its own row above the dashboard placeholder until spec 8 moves it into the grid.
7. **Water page.**
   - The hero and chart reuse spec 5's `NutritionMetricSummary` and `NutritionTrendChart`, which gained a sky accent and whole-number ml.
   - The log covers the whole range, grouped by day ("Today" for 1d), so a backfilled drink can still be edited or deleted.
   - Times are formatted in the user's health timezone, so server and client render the same text.
   - `?add=water` opens the add dialog, like `?add=food`.
8. **Undo.**
   - The add toast's Undo calls `deleteWater(id)` and shows "Removed".
   - `deleteWater` returns an HMAC-signed token holding the exact row (id, date, amount, `loggedAt`, `createdAt`). The token is bound to the user and expires after 2 minutes; the toast offers Undo for 5 s.
   - `restoreWater` re-inserts the row with its original id, so a second Undo does nothing.
   - `lib/health/undo-token.ts` now seals and opens any payload, with the food-entry and water tokens built on top. Neither token is accepted as the other.
9. **Out of scope, as the spec says:** reminders, beverage-specific hydration factors (coffee and tea count as water) and wearables.

### Verified

- `npm test` (195 tests: 14 in the new `water.test.ts`, 6 new schema tests and 3 new undo-token tests), `npx tsc --noEmit`, `npm run lint` (only the existing warning in `team-management-view.tsx`) and `npm run build` pass.
- Against the dev DB, a script ran the mutation cores with a temporary user signed up through the dev server, plus a second user. Both were deleted afterwards. 23/23 checks passed:
  - Adding 500 ml created one row and returned its id.
  - An immediate repeat and two concurrent identical adds each wrote one row; the same amount after 1.5 s was a new drink.
  - An edit changed only the amount; the date, `loggedAt` and `createdAt` stayed.
  - The other user couldn't edit, delete or use the undo token.
  - Future dates were rejected and a backfill allowed.
  - 9,950 ml gave no warning, 10,050 ml warned, 15,000 ml was allowed and 15,001 ml was rejected with the message. An edit couldn't pass the cap either.
  - Undo after an add, and Undo after a delete, restored the previous total. The restored row had the same id and timestamps, and a second Undo did nothing.
- With a real session, `/health/water` at 1d, 7d and 30d and `/health` at 1d, 7d and 30d returned 200 with no error markers. The card and the page showed the same totals (750 ml today; a 1,043 ml daily average over 30 days), and the card's link kept the range.
- Still to click through in a browser during review:
  - the card's two tab stops and the popover
  - the toasts and both Undo actions
  - the 1-second cooldown
  - the add and edit dialogs and `?add=water`
  - chart rendering and the mobile layout
