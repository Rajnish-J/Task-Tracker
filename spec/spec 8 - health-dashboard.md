---
spec: "Health Dashboard"
slug: health-dashboard
module: health
status: draft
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

- [ ] Create `components/health/health-range-filter.tsx` (client):
  - `useRouter`, `usePathname`, `useSearchParams`
  - `startTransition` → `router.push` with the new range (mirror `DashboardShell`)
  - `aria-pressed` or a radio group with a visible active state
  - preserve `add` and other params
- [ ] Default to `1d`; validate against `HEALTH_RANGE_VALUES`; unknown values fall back to `1d` and replace the URL.
- [ ] Show a compact label for the resolved window (`Today`, `Last 3 days`, …) and the actual dates (`Mar 1 – Mar 3`).
- [ ] Expose `resolveHealthRange(range, now)` from `lib/health/range.ts` returning `{ start, end, days, label }`, using `startOfDay`/`endOfDay` from `date-fns`.
- [ ] Add `isPending` skeleton behavior identical to `DashboardShell` (skeleton cards, not a blank page).

**Acceptance criteria**

- [ ] Changing range updates the URL and the data.
- [ ] Browser back/forward restores the previous range.
- [ ] Range survives navigation to a metric page and back.
- [ ] No full page reload.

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

- [ ] `getHealthProfile()` — profile row or null, memoized with React `cache()` per request.
- [ ] `getHealthDashboardData(range)` returning:
  - `range` metadata
  - `days: { date: string; calories; carbs; sugar; protein; fat; fiber; waterMl; steps; activeMinutes; burned; weightKg? }[]` for charts
  - `totals`: sums for the range
  - `averages`: per-day averages
  - `previousTotals`: same-length window immediately before `start` for deltas
  - `latestWeight`, `weightChangeKg`
  - `micros`: `{ key, label, total, rda, pct }[]`
  - `targets` from the profile
- [ ] Aggregate food data by joining `FoodEntry` → `MealLog` and grouping by `logDate`; do **not** join `FoodItem` (snapshots are complete).
- [ ] Aggregate water/activity by `logDate`; take the latest body metric per day.
- [ ] Use SQL `sum()`/`group by` via Drizzle rather than loading all rows and reducing in JS.
- [ ] For days with no rows, fill zeros in the returned `days` array so charts have a continuous axis.
- [ ] Keep `previousTotals` to one extra query window; do not fetch all history.
- [ ] Add `getDailyNutrition(userId, date)` used by detail pages (meals + entries).
- [ ] Add `getHealthEntries({ metric, range, limit })` for detail tables.

**Acceptance criteria**

- [ ] A 30-day dashboard runs a bounded number of queries (target: ≤ 8).
- [ ] Totals equal the sum of the per-day buckets.
- [ ] Previous-window deltas are correct for every range length.
- [ ] Zero-data ranges return zeros, not `null` or errors.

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

- [ ] Create `components/health/health-dashboard-cards.tsx`.
- [ ] Each card is a `Link` wrapping a `Card`; add `hover:border-<accent>/40`, `focus-visible:ring`, and `aria-label` describing the destination.
- [ ] Show a compact progress bar or ring; clamp visual progress at 100% but display the real percentage in text.
- [ ] Sugar, weight, and calories-over-target need a semantic color (over limit = rose, near limit = amber, on track = emerald).
- [ ] Multi-day ranges show **range total** as the primary number and **daily average** as secondary, except weight (latest).
- [ ] Add a subtle "View details →" affordance.
- [ ] Add a `DashboardSkeleton` equivalent (`components/health/health-dashboard-skeleton.tsx`).

**Acceptance criteria**

- [ ] Eleven cards render with no data and with full data.
- [ ] Clicking any card navigates to the correct `/health/*` route with `?range=` preserved.
- [ ] Tab order is logical (row by row) and every card is one tab stop.
- [ ] Progress values match the aggregation output exactly.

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

- [ ] `components/health/health-charts.tsx` (client):
  - **Calories vs target**: bars for intake, dashed line for target, per day.
  - **Macros**: stacked bars for protein/carbs/fat grams per day.
  - **Hydration**: bars for ml per day with a target reference line.
  - **Steps**: bars for steps per day with a target reference line.
- [ ] Use `ChartContainer`/`ChartTooltip`/`ChartLegend` and CSS variables `--chart-1..5` or health-specific `--health-*` vars.
- [ ] Single-day ranges should still render: one bar per chart plus the target line.
- [ ] Format tick labels: `0.5k`, `1.2k` for large numbers; `L` for water.
- [ ] Empty state per chart: "No data for this range" instead of an empty axis.
- [ ] Charts must be client components; data is passed from the server page.

**Acceptance criteria**

- [ ] Charts render for all six ranges with 0, 1, and 30 days of data.
- [ ] Tooltips show the date and exact value/unit.
- [ ] Colors remain distinguishable in dark mode and for color-blind palettes.
- [ ] No hydration warnings.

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

- [ ] Build hrefs with `healthMetricHref(metricKey, range)` from the registry.
- [ ] Preserve `?range=` and remove `?add=` from card links.
- [ ] Add per-card route params where the detail page needs a tab (`steps` vs `activity`).
- [ ] Use `Link` with `scroll={false}` so the rail/header do not jump.
- [ ] Ensure the destination page's range filter highlights the incoming range.

**Acceptance criteria**

- [ ] 11/11 cards navigate to the right page.
- [ ] Range is preserved on every card.
- [ ] Open-in-new-tab works.
- [ ] No nested interactive elements inside the link (badge/buttons must be spans).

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

- [ ] Add `app/(workspace)/(health)/(app)/health/loading.tsx` (replace spec 2's generic skeleton) using `HealthDashboardSkeleton`.
- [ ] On range change, keep the previous content mounted with `opacity-60` + pointer-events-off while the skeleton is not yet needed; prefer the existing `isPending ? skeleton : children` approach for consistency.
- [ ] Empty state when the user has zero logs in the range: a single card with "Nothing logged yet" plus the three primary add actions (Food, Water, Activity).
- [ ] Error boundary `error.tsx` for the health group with a retry button (`reset()`).
- [ ] Toasts for refresh failures are handled by the add flows (spec 9), not here.
- [ ] Cache posture: `force-dynamic`; no stale dashboard after an add.

**Acceptance criteria**

- [ ] Slow network shows skeleton, not `0` values followed by a jump.
- [ ] A thrown query error shows the error boundary, not a white screen.
- [ ] Empty state add buttons open the right dialogs.
- [ ] After adding data, `router.refresh()` updates the dashboard immediately.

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

- [ ] `components/health/health-recent-activity.tsx`:
  - Today's meals (meal type, item count, kcal) with a link to the calorie detail page
  - Last 5 water events with time
  - Last 3 workouts with type and duration/steps
  - Latest weigh-in
- [ ] Limit each list to 5 rows; "View all" links preserve the range.
- [ ] Empty per-list copy ("No meals logged today").
- [ ] Wire the header `+ Add` to the category chooser from spec 9; the dashboard never picks a metric itself.
- [ ] When a dialog closes successfully, `router.refresh()` and keep the range.

**Acceptance criteria**

- [ ] Recent data reflects all logs, not only the current range (it is a "recent" panel).
- [ ] Each row links to the matching detail page.
- [ ] Add flow opens the chooser on the dashboard and the direct form on detail pages.
- [ ] No duplicate fetch: reuse `getHealthDashboardData` output where possible.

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

- [ ] Dashboard renders all 11 cards and 4 charts for every range.
- [ ] Range URL state works across cards, tabs, and back/forward.
- [ ] Aggregation layer is tested with seeded data.
- [ ] Skeleton/empty/error states verified.
- [ ] Card click-through verified for all metrics.
- [ ] Lighthouse performance on a 30-day range is acceptable (< 2 s server render locally).
