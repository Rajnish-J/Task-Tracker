---
spec: "Health Dashboard"
slug: health-dashboard
module: health
status: done
branch: feat/health-tracker
order: 8
depends_on: ["health-navigation-and-shell", "health-body-metrics-and-goals"]
---

# Spec: Health Dashboard

## 1. Context & goals

The dashboard answers one question in five seconds: **"How am I doing against my targets for the selected period?"**

It shows calories, macros, sugar, fiber, micronutrient coverage, water, steps, workouts, and weight. Each summary card is a link to its detailed page. The whole page reacts to a date-range filter: **1 day, 3 days, 5 days, 1 week, 2 weeks, 1 month**.

Goals:

- Correct aggregates for every range, inclusive of today.
- Targets and progress come from the user's profile (spec 3).
- A card click always lands on a page scoped to the same range.
- The page stays fast: one server data call, SQL aggregation, no client-side joins.
- Loading and empty states that match the existing dashboard quality bar.

## 2. UX outline

```
HealthHeader
  Health / Dashboard · [1d 3d 5d 7d 14d 30d] · [+ Add]
Range summary strip
  "Mar 1 – Mar 7 · 7 days" + "Compared with previous 7 days"
Card grid (3 columns desktop, 2 tablet, 1 mobile)
  Calories | Carbs | Sugar
  Protein  | Fat   | Fiber
  Water    | Steps | Workouts
  Weight   | Micros
Charts
  Calories intake vs target (bar + line)
  Macro split (stacked bar per day)
  Hydration (bar per day vs target)
  Steps (bar per day vs target)
Recent activity
  Today's meals, water events, workouts, latest weight (compact lists)
```

## 3. Metric registry

Create `lib/health/metrics.ts` as the single source for labels, units, colors, routes, and aggregation keys:

```ts
export type HealthMetricKey =
  | "calories" | "carbs" | "sugar" | "protein" | "fat" | "fiber"
  | "micros" | "water" | "steps" | "activity" | "weight";

export const HEALTH_METRICS = {
  calories: { label: "Calories", unit: "kcal", href: "/health/calories", accent: "amber", ... },
  ...
} satisfies Record<HealthMetricKey, HealthMetricConfig>;
```

Every card, detail page, and add flow reads from this registry. Do not duplicate labels/routes.

## 4. Sub-issues

### HT-DASH-01 · Range filter with URL state and transition

- **Spec:** Health Dashboard
- **Sub-issue:** Range filter with URL state and transition
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-NAV-05

**Description**

A segmented control for `1d`, `3d`, `5d`, `7d`, `14d`, `30d` (labels: Today, 3 days, 5 days, 1 week, 2 weeks, 1 month). The selection lives in `?range=` so every page and link is shareable.

**Tasks**

- [x] Create `components/health/health-range-filter.tsx` (client):
  - `useRouter`, `usePathname`, `useSearchParams`
  - `startTransition` → `router.push` with the new range (mirror `DashboardShell`)
  - `aria-pressed` or a radio group with a visible active state
  - preserve `add` and other params
- [x] Default to `1d`; validate against `HEALTH_RANGE_VALUES`; unknown values fall back to `1d` and replace the URL.
- [x] Show a compact label for the resolved window (`Today`, `Last 3 days`, …) and the actual dates (`Mar 1 – Mar 3`).
- [x] Expose `resolveHealthRange(range, now)` from `lib/health/range.ts` returning `{ start, end, days, label }`, using `startOfDay`/`endOfDay` from `date-fns`. _(`resolveHealthRange(range, today)` works on calendar-date strings instead, `{ from, to, days, label, dates, previous }`, so there is no UTC shift)_
- [x] Add `isPending` skeleton behavior identical to `DashboardShell` (skeleton cards, not a blank page).

**Acceptance criteria**

- [x] Changing range updates the URL and the data.
- [ ] Browser back/forward restores the previous range. _(each pick pushes a history entry; to click through in review)_
- [x] Range survives navigation to a metric page and back.
- [ ] No full page reload. _(client navigation inside a transition; to click through in review)_

**Validation / edge cases**

- Ranges are inclusive of today: `1d` = today 00:00–23:59; `7d` = today + previous 6 days.
- Timezone: resolve dates on the server using the same day boundary as the log dates (calendar date strings, no UTC shift).
- Future ranges are not allowed.

---

### HT-DASH-02 · Aggregation layer for all metrics

- **Spec:** Health Dashboard
- **Sub-issue:** Aggregation layer for all metrics
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-DB-06, HT-DASH-01

**Description**

Add `lib/health/data.ts` with server-only query helpers. Return one serializable object for the dashboard and smaller helpers reused by detail pages.

**Tasks**

- [x] `getHealthProfile()` — profile row or null, memoized with React `cache()` per request.
- [x] `getHealthDashboardData(range)` returning:
  - `range` metadata
  - `days: { date: string; calories; carbs; sugar; protein; fat; fiber; waterMl; steps; activeMinutes; burned; weightKg? }[]` for charts
  - `totals`: sums for the range
  - `averages`: per-day averages
  - `previousTotals`: same-length window immediately before `start` for deltas
  - `latestWeight`, `weightChangeKg`
  - `micros`: `{ key, label, total, rda, pct }[]`
  - `targets` from the profile
- [x] Aggregate food data by joining `FoodEntry` → `MealLog` and grouping by `logDate`; do **not** join `FoodItem` (snapshots are complete).
- [x] Aggregate water/activity by `logDate`; take the latest body metric per day.
- [x] Use SQL `sum()`/`group by` via Drizzle rather than loading all rows and reducing in JS.
- [x] For days with no rows, fill zeros in the returned `days` array so charts have a continuous axis.
- [x] Keep `previousTotals` to one extra query window; do not fetch all history.
- [x] Add `getDailyNutrition(userId, date)` used by detail pages (meals + entries).
- [x] Add `getHealthEntries({ metric, range, limit })` for detail tables.

**Acceptance criteria**

- [x] A 30-day dashboard runs a bounded number of queries (target: ≤ 8). _(6 for any range)_
- [x] Totals equal the sum of the per-day buckets.
- [x] Previous-window deltas are correct for every range length.
- [x] Zero-data ranges return zeros, not `null` or errors.

**Validation / edge cases**

- Avoid `sum()` returning `null` for empty windows; coerce with `coalesce(..., 0)`.
- `real` sums can produce floating-point noise; round for display only, keep full precision in data.
- Weight is a point-in-time metric: use the latest value, not a sum.

---

### HT-DASH-03 · KPI cards and progress

- **Spec:** Health Dashboard
- **Sub-issue:** KPI cards and progress
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-DASH-02, HT-METRIC-01 (spec 3)

**Description**

Eleven cards, each with current value, unit, target (where meaningful), progress, delta vs previous window, icon, accent, and a link to its detail page.

**Card contract**

| Card | Primary value | Secondary | Target source |
|---|---|---|---|
| Calories | total kcal (avg/day in multi-day ranges) | `x / target` | `calorieTarget` |
| Carbs | g | `% of calories` | `carbTargetG` |
| Sugar | g | limit | `sugarLimitG` |
| Protein | g | `x / target` | `proteinTargetG` |
| Fat | g | `% of calories` | `fatTargetG` |
| Fiber | g | `x / target` | `fiberTargetG` |
| Water | L or ml | `x / target` | `waterTargetMl` |
| Steps | total / avg per day | `x / target` | `stepTarget` |
| Workouts | count + active minutes | kcal burned | optional weekly minutes goal |
| Weight | latest kg | change since range start | `targetWeightKg` |
| Micros | coverage % | `n of 11 nutrients met` | RDA constants |

**Tasks**

- [x] Create `components/health/health-dashboard-cards.tsx`.
- [x] Each card is a `Link` wrapping a `Card`; add `hover:border-<accent>/40`, `focus-visible:ring`, and `aria-label` describing the destination.
- [x] Show a compact progress bar or ring; clamp visual progress at 100% but display the real percentage in text.
- [x] Sugar, weight, and calories-over-target need a semantic color (over limit = rose, near limit = amber, on track = emerald).
- [x] Multi-day ranges show **range total** as the primary number and **daily average** as secondary, except weight (latest). _(reversed: the daily average is primary so it reads against the daily target, as on the spec 6/7 cards; the range total is the second line)_
- [x] Add a subtle "View details →" affordance.
- [x] Add a `DashboardSkeleton` equivalent (`components/health/health-dashboard-skeleton.tsx`).

**Acceptance criteria**

- [x] Eleven cards render with no data and with full data.
- [x] Clicking any card navigates to the correct `/health/*` route with `?range=` preserved.
- [ ] Tab order is logical (row by row) and every card is one tab stop. _(cards render in grid order, one link each; the water, steps and workout `+` are a second stop beside the link. To click through in review)_
- [x] Progress values match the aggregation output exactly.

**Validation / edge cases**

- Targets can be null before onboarding completes; show "Set a target" instead of `NaN`.
- Weight card shows "No weigh-in yet" when there is no metric.
- Micros coverage is based on the average daily intake for multi-day ranges, not the raw range total.

---

### HT-DASH-04 · Dashboard charts

- **Spec:** Health Dashboard
- **Sub-issue:** Dashboard charts
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-DASH-02

**Description**

Four charts built with the existing Recharts + `components/ui/chart.tsx` conventions used by `dashboard-charts.tsx`.

**Tasks**

- [x] `components/health/health-charts.tsx` (client):
  - **Calories vs target**: area for intake per day, dashed line for target; days over target are marked in rose.
  - **Macros**: donut of protein/carbs/fat grams summed over the range.
  - **Hydration**: progress ring of average water per day against the target.
  - **Steps**: bars for steps per day with a target reference line.
- [x] Use `ChartContainer`/`ChartTooltip`/`ChartLegend` and CSS variables `--chart-1..5` or health-specific `--health-*` vars. _(per-metric light/dark colours through `ChartConfig` themes, as `NutritionTrendChart` already does; `--chart-*` are greys in this theme)_
- [x] Single-day ranges should still render: a dot for calories and a bar for steps, each with the target line; the donut and ring show that day.
- [x] Format tick labels: `0.5k`, `1.2k` for large numbers; `L` for water.
- [x] Empty state per chart: "No data for this range" instead of an empty axis.
- [x] Charts must be client components; data is passed from the server page.

**Acceptance criteria**

- [ ] Charts render for all six ranges with 0, 1, and 30 days of data. _(the dashboard rendered for all six ranges, and the empty-chart state is covered by tests; chart drawing to check in review)_
- [ ] Tooltips show the date and exact value/unit. _(to check in review)_
- [ ] Colors remain distinguishable in dark mode and for color-blind palettes. _(macro colours differ in hue and lightness; to check in review)_
- [ ] No hydration warnings. _(times are formatted on the server in the user's timezone; to check in the browser console)_

**Validation / edge cases**

- Recharts needs a fixed height; use `h-64` wrappers.
- Large 30-day x-axes should show fewer ticks (`interval="preserveStartEnd"`).
- Do not animate on first render if it causes layout shift in the skeleton handoff.

---

### HT-DASH-05 · Click-through navigation from cards

- **Spec:** Health Dashboard
- **Sub-issue:** Click-through navigation from cards
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-DASH-03

**Description**

Every card is a real link so middle-click/open-in-new-tab works. The target page must receive the same range.

**Tasks**

- [x] Build hrefs with `healthMetricHref(metricKey, range)` from the registry.
- [x] Preserve `?range=` and remove `?add=` from card links.
- [x] Add per-card route params where the detail page needs a tab (`steps` vs `activity`). _(not needed: steps and workouts are separate routes)_
- [x] Use `Link` with `scroll={false}` so the rail/header do not jump.
- [x] Ensure the destination page's range filter highlights the incoming range.

**Acceptance criteria**

- [x] 11/11 cards navigate to the right page.
- [x] Range is preserved on every card.
- [ ] Open-in-new-tab works. _(every card and recent row is a real `<a>`; to click through in review)_
- [x] No nested interactive elements inside the link (badge/buttons must be spans).

**Validation / edge cases**

- The micros card goes to `/health/micro-nutrients`.
- The workouts card goes to `/health/activity`, not `/health/steps`.

---

### HT-DASH-06 · Loading, empty, error, and refresh states

- **Spec:** Health Dashboard
- **Sub-issue:** Loading, empty, error, and refresh states
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-DASH-02

**Description**

The dashboard should never flash empty content or show a blank screen during a range change.

**Tasks**

- [x] Add `app/(workspace)/(health)/(app)/health/loading.tsx` (replace spec 2's generic skeleton) using `HealthDashboardSkeleton`. _(in a `(dashboard)` route group so it covers `/health` only; the metric pages keep the generic one)_
- [x] On range change, keep the previous content mounted with `opacity-60` + pointer-events-off while the skeleton is not yet needed; prefer the existing `isPending ? skeleton : children` approach for consistency.
- [x] Empty state when the user has zero logs in the range: a single card with "Nothing logged yet" plus the three primary add actions (Food, Water, Activity).
- [x] Error boundary `error.tsx` for the health group with a retry button (`reset()`). _(`unstable_retry()`, the Next 16 name)_
- [x] Toasts for refresh failures are handled by the add flows (spec 9), not here. _(nothing added here)_
- [x] Cache posture: `force-dynamic`; no stale dashboard after an add.

**Acceptance criteria**

- [ ] Slow network shows skeleton, not `0` values followed by a jump. _(to check with network throttling in review)_
- [ ] A thrown query error shows the error boundary, not a white screen. _(`health/error.tsx`; to check in review)_
- [ ] Empty state add buttons open the right dialogs. _(the buttons set `?add=food`, `water` or `steps`, and every `?add=` URL rendered on the production build; to click through in review)_
- [x] After adding data, `router.refresh()` updates the dashboard immediately.

**Validation / edge cases**

- Skeleton must match the final grid so there is no layout shift.
- Do not render the empty state while `isPending`.

---

### HT-DASH-07 · Recent activity panel and dashboard add orchestration

- **Spec:** Health Dashboard
- **Sub-issue:** Recent activity panel and dashboard add orchestration
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-DASH-02, HT-ADD-02 (spec 9)

**Description**

Below the charts, a compact three-column panel shows the latest food, water, and workout entries so the dashboard is actionable, not just analytical.

**Tasks**

- [x] `components/health/health-recent-activity.tsx`:
  - Today's meals (meal type, item count, kcal) with a link to the calorie detail page
  - Last 5 water events with time
  - Last 3 workouts with type and duration/steps
  - Latest weigh-in
- [x] Limit each list to 5 rows; "View all" links preserve the range.
- [x] Empty per-list copy ("No meals logged today").
- [x] Wire the header `+ Add` to the category chooser from spec 9; the dashboard never picks a metric itself. _(a minimal chooser for now, `health-add-chooser.tsx`; spec 9 replaces it)_
- [x] When a dialog closes successfully, `router.refresh()` and keep the range.

**Acceptance criteria**

- [x] Recent data reflects all logs, not only the current range (it is a "recent" panel).
- [x] Each row links to the matching detail page.
- [ ] Add flow opens the chooser on the dashboard and the direct form on detail pages. _(to click through in review)_
- [x] No duplicate fetch: reuse `getHealthDashboardData` output where possible.

**Validation / edge cases**

- Recent panel must not query the entire history; use `limit` + `orderBy desc`.
- Dates render in the user's local day, not UTC.
- If there are no logs at all, the panel is hidden and the empty state from HT-DASH-06 is shown instead.

## 5. Out of scope

- Detail page layouts (specs 3, 5-7).
- Add dialog internals (spec 9).
- Goal/target calculation (spec 3).
- Food import (spec 4).

## 6. Definition of done

- [x] Dashboard renders all 11 cards and 4 charts for every range. _(cards checked against seeded data at 1d, 7d and 30d, and every range returns 200; chart drawing to check in review)_
- [x] Range URL state works across cards, tabs, and back/forward. _(cards, tabs, rail and breadcrumb all carry `?range=`; back/forward to click through in review)_
- [x] Aggregation layer is tested with seeded data.
- [ ] Skeleton/empty/error states verified. _(the empty state was verified on the production build; the skeleton and the error boundary are still to click through)_
- [x] Card click-through verified for all metrics.
- [ ] Lighthouse performance on a 30-day range is acceptable (< 2 s server render locally). _(the 30-day dashboard rendered in 1.3 s warm on the local production build; Lighthouse not run)_

## 7. Implementation notes

1. **Range windows.**
   - `resolveHealthRange(range, today)` (`lib/health/range.ts`) works on calendar-date strings from `getHealthToday`, like every log date, so there is no UTC shift and the window never reaches the future.
   - It also returns the same-length window just before the range, used for the deltas, and its label ("yesterday", "the previous 7 days").
2. **Transition.**
   - `HealthRangeTransitionProvider` sits in the health shell. The range filter's segments stay real links, but a plain click navigates inside the shared transition. Modified clicks (new tab, new window) behave as normal links.
   - While a change is pending, `HealthRangePending` swaps the dashboard below the header for `HealthDashboardSkeleton`. The metric pages are unchanged.
3. **Aggregation.** `getHealthDashboardData(range)` runs 6 queries for any range:
   - the profile (memoised with `cache()`)
   - per-day SQL sums of food (FoodEntry joined to MealLog only), water and activity, from `dashboardLoadFrom` (the previous window, and at least 7 days) to today
   - the weigh-ins in the range, and the last one before it

   The pure `buildDashboardData` (`lib/health/dashboard.ts`) shapes the result:
   - zero-filled `days`, `totals`, `averages` and `previousTotals`
   - `latestWeight`, and `weightChangeKg` against the last weigh-in before the range (else the range's first)
   - `micros`, the daily-average coverage from `microCoverage`
   - `weekActiveMinutes`, targets and `hasLogs`

   Workout minutes, burn and count only include entries with a duration, as on the workouts page.
4. **Cards.**
   - `dashboardCards(data)` (`lib/health/dashboard-cards.ts`) is a pure model of all 11 cards in grid order. `HealthKpiCard` renders it.
   - Multi-day ranges show the **daily average** as the main number, so it compares with the daily target, and the range total below it. The draft said the reverse; this keeps the spec 6/7 cards' convention.
   - Calories and sugar are emerald under 90% of the target, amber from 90% to 100% and rose above it. Weight is emerald moving towards the target weight and rose moving away. Other cards keep their accent.
   - Bars stop at 100%, but the text shows the real percentage. A missing target shows "Set a target", and a missing weigh-in shows "No weigh-in yet".
   - Deltas compare range sums with the previous window. When that window is empty, the card says "New".
   - The water presets and the steps and workout dialogs are siblings of the card link, never inside it. The grid replaces the separate spec 6/7 dashboard cards, which were deleted.
5. **Charts** (`health-charts.tsx`):
   - Calories, water and steps reuse `NutritionTrendChart`. It gained a y-tick formatter ("1.2k", "2.5 L") and `interval="preserveStartEnd"` on the x-axis.
   - Macros is a stacked bar in red, yellow and blue, chosen to differ in lightness for colour-blind readers.
   - A chart with nothing to draw shows "No data for this range".
6. **Click-through.**
   - `healthMetricHref(key, range)` (`lib/health/metrics.ts`) builds every card link. It carries the range and never `?add=`.
   - The metric tabs now carry only the range. They used to carry every param, so `?add=` could follow a tab to another page.
   - The breadcrumb's "Health" link and the rail logo now keep the range on the way back to the dashboard.
7. **States.**
   - The dashboard lives in a `(dashboard)` route group with its own `loading.tsx`, the dashboard skeleton. The metric pages keep the generic skeleton.
   - `health/error.tsx` renders inside the shell and retries with `unstable_retry()` (Next 16).
   - With nothing logged in the range, one "Nothing logged yet" card replaces the cards and charts. Its Food, Water and Activity buttons open their dialogs on the dashboard.
8. **Add on the dashboard.**
   - `HealthAddDialogs` mounts the meal, water, steps, workout and weigh-in dialogs without triggers. Each opens from `?add=food|water|steps|workout|weight`, using the existing deep links plus a new `?add=weight` on `BodyMetricDialog`.
   - `useOpenHealthAdd` sets the param with `history.replaceState`, so there is no server round trip or history entry.
   - The header's `+ Add` is a minimal chooser over these five. Spec 9 (HT-ADD-01/02) replaces it.
9. **Recent panel.**
   - `getHealthRecentActivity(today)` makes bounded queries for today's meals (up to 5), the last 5 drinks and the last 3 activity entries. The latest weigh-in reuses `getLatestBodyMetric`.
   - Times are formatted on the server in the user's health timezone.
   - The panel is hidden when nothing has ever been logged.
10. **Dashboard / Cards views** (added in review).
    - Tabs beside the range summary let the user choose the layout:
      - **Dashboard:** the goal and insights row, the charts and the recent panel.
      - **Cards:** the 11 metric cards.
    - Both views come from the same data. Switching is instant and saves the pick in the `health-dashboard-view` cookie, so the server and `loading.tsx` render the chosen view directly next time. The default is Dashboard.
    - While a range change is pending, only the active view swaps to its skeleton. The tabs and the summary stay.
11. **Detail-page helpers.** `getDailyNutrition(date)` and `getHealthEntries({ metric, range, limit })` are in `lib/health/data.ts` and reuse the existing loaders. No page uses them yet.

### Verified

- `npm test` passes: 292 tests, 34 of them new:
  - `range.test.ts`: 8
  - `dashboard.test.ts`: 14
  - `dashboard-cards.test.ts`: 8
  - `metrics.test.ts`: 4
- `npx tsc --noEmit` passes, apart from stale `.next/dev` route types for the moved page. `npm run lint` shows only the existing warning in `team-management-view.tsx`. `npm run build` passes in a clean worktree.
- The new aggregation and recent-activity SQL ran read-only against the dev DB.
- A temporary account on the production build (deleted afterwards) was seeded with meals, water, activity and weigh-ins. The dashboard showed:
  - **Today:** 1,300 kcal (−38% vs yesterday) and sugar 55 g, "5 g over" in rose. Water was 1,250 ml, steps 6,000 and 1 workout, with "75 of 150 min this week". The latest weight was 70.6 kg, and 1 of 11 micronutrients was met.
  - **7 days:** 743 kcal a day (+247%), water +8%, 2 workouts, and weight −1.4 kg since the range start.
  - **30 days:** 3 workouts and 135 active minutes.
  - **Recent:** Breakfast with 2 items (700 kcal) and Lunch with 1 item (600 kcal).
  - **Empty:** with the logs cleared, "Nothing logged yet" replaced the cards, charts and recent panel.
- These URLs returned 200 with no error markers:
  - every range, and `?range=bogus`
  - `?add=food`, `water`, `steps`, `workout` and `weight`
  - the calories, sugar, steps, activity, water, weight and micronutrient pages
- Links:
  - All 11 card links carry the range.
  - Tabs, the breadcrumb and the rail logo keep the range.
- Still to click through in a browser during review:
  - the range transition skeleton, and back/forward
  - card tab order and open-in-new-tab
  - chart drawing, tooltips and dark mode
  - the chooser and the empty-state dialogs
  - the error boundary
