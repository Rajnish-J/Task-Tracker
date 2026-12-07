---
spec: "Health Hydration Tracking"
slug: health-hydration
module: health
status: draft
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

- [ ] `addWater({ amountMl, logDate? })`:
  - Zod parse, default `logDate` to today, reject future dates
  - insert a `WaterLog` row owned by the current user
  - return the created row id
- [ ] `updateWater({ id, amountMl })` and `deleteWater({ id })` with ownership checks.
- [ ] `getWaterDay(date)` returning entries + total; `getWaterTrend(range)` returning per-day totals.
- [ ] `app/health-actions.ts` wrappers: `addWater`, `updateWater`, `deleteWater`, each revalidating `/health`, `/health/water`, and the dashboard.
- [ ] Presets in `lib/health/constants.ts`: `[250, 500, 750, 1000]`.
- [ ] Support a `source` field? Not in v1; keep the table minimal.

**Acceptance criteria**

- [ ] Adding 500 ml creates one row and returns its id.
- [ ] Editing changes only the amount.
- [ ] Deleting removes only the current user's row.
- [ ] Future dates are rejected.
- [ ] Unauthenticated calls fail.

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

- [ ] Card shows total for the range, daily average for multi-day ranges, target, progress ring, and "x ml left".
- [ ] Clicking the card body navigates to `/health/water?range=…`.
- [ ] A `+` icon button inside the card opens the water quick-add popover with presets (this is the only add control allowed inside a link card; use a non-nested layout: card is a div with separate link and button zones).
- [ ] After quick add: toast ("+500 ml"), optimistic ring increment is optional, `router.refresh()` is required.
- [ ] On the water page, the same presets appear as large buttons.

**Acceptance criteria**

- [ ] One tap adds a preset and updates the ring.
- [ ] The card click and the plus button do not trigger each other.
- [ ] Ring caps visually at 100% but text shows e.g. `112%`.
- [ ] Works with a null target (falls back to 3,000 ml and shows "default goal").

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

- [ ] Server page loads `getWaterDetail(range)`:
  - per-day totals and target
  - today's entries (time, amount)
  - history rows (date, total, % of goal)
- [ ] `components/health/water-detail-view.tsx`:
  - hero with progress ring
  - preset buttons (250/500/750/1000)
  - custom amount input (ml) in a small popover
  - daily bar chart with target line
  - today's log list with edit/delete
  - history table with a "goal met" badge
- [ ] Add button in the header opens the same quick-add dialog.
- [ ] Empty state: "No water logged yet" + presets.

**Acceptance criteria**

- [ ] Totals match the dashboard card for the same range.
- [ ] Presets add instantly and the list updates.
- [ ] Editing an entry updates the day total and chart.
- [ ] Deleting shows an undo toast.
- [ ] 1-day and 30-day ranges both render correctly.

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

- [ ] Zod schema: `amountMl` integer 1–5,000; `logDate` ISO date not in the future; `id` cuid.
- [ ] Business rule: if today's total + new amount > 15,000, reject with "That would exceed the daily safe limit".
- [ ] Above 10,000 ml: allow but return a warning flag the UI shows as a toast.
- [ ] Idempotency: disable submit for 1 second and ignore a second identical request from the same user within 1.5 s.
- [ ] Undo: delete toast action calls `deleteWater(id)`, refreshes, and shows "Removed".
- [ ] Custom amount: numeric only, step 50, no decimals.
- [ ] Unit tests for the daily cap and the idempotency helper.

**Acceptance criteria**

- [ ] Double-clicking a preset adds only one row.
- [ ] 15,001 ml/day is rejected with a clear message.
- [ ] Undo restores the previous total.
- [ ] Negative, zero, and text inputs are rejected in the UI and server.

**Validation / edge cases**

- Hydration goals are not medical advice; the copy stays neutral.
- Allow logging water for yesterday (backfill), not for tomorrow.
- The daily cap is evaluated server-side only.

## 4. Out of scope

- Reminder notifications/push.
- Beverage-specific hydration factors (coffee/tea count as water in v1).
- Integration with wearable water trackers.

## 5. Definition of done

- [ ] Add/edit/delete/undo works from dashboard and water page.
- [ ] Goal ring and presets behave correctly for every range.
- [ ] Validation and daily cap enforced server-side.
- [ ] Detail page matches dashboard totals.
- [ ] Empty and loading states covered.
