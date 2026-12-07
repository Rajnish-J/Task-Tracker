---
spec: "Health Activity & Fitness Tracking"
slug: health-activity
module: health
status: draft
branch: feat/health-tracker
order: 7
depends_on: ["health-dashboard", "health-body-metrics-and-goals"]
---

# Spec: Health Activity & Fitness Tracking

## 1. Context & goals

Activity covers two related but distinct logs:

1. **Steps** — walking/running step counts, with optional duration and distance.
2. **Workouts** — jogging, running, cycling, gym, yoga, swimming, walking with duration/calories.

The purpose is weight-loss or maintenance support, so burned calories and active minutes matter alongside intake.

Goals:

- Log steps in under 15 seconds.
- Log a workout with duration, intensity, and automatic calorie-burn estimate.
- Show steps vs target and weekly active minutes.
- Keep intake and burn separate: never silently subtract burned calories from the calorie target (show net as a secondary insight).

## 2. UX outline

```
/health/steps
  Header: Steps · range · [+ Add steps]
  Hero: total / daily average, target, progress
  Chart: steps per day vs target
  Entries: date, steps, distance, duration, source
  Insight: best day, consistency %, 7-day average

/health/activity
  Header: Activity · range · [+ Add workout]
  Hero: active minutes, workouts count, kcal burned
  Chart: burned kcal per day + active minutes
  Breakdown: by activity type (donut/stacked)
  Entries: date, type, duration, intensity, kcal, distance
```

## 3. Sub-issues

### HT-ACT-01 · Activity logging form

- **Spec:** Health Activity & Fitness Tracking
- **Sub-issue:** Activity logging form
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-DB-05, HT-ADD-01

**Description**

One dialog handles both step-only entries and workouts, adapting its fields to the selected type.

**Tasks**

- [ ] `components/health/activity-log-dialog.tsx`:
  - type selector: Walking, Jogging, Running, Cycling, Gym, Yoga, Swimming, Other
  - date (default today, max today)
  - dynamic fields:
    - steps (walking/jogging/running): integer, optional
    - durationMin: required for workouts, optional for step-only
    - distanceKm: optional; auto-suggest from steps (0.0008 km/step)
    - intensity: low/moderate/high (default moderate)
    - caloriesBurned: auto-computed, editable with an "auto" reset
    - notes ≤ 300 chars
  - live burn preview
  - save disabled while invalid/submitting
- [ ] Smart defaults: steps type → only steps; workout type → duration + intensity.
- [ ] Edit mode hydrates the row.
- [ ] Mobile-friendly sheet layout.

**Acceptance criteria**

- [ ] A 30-minute jog at 70 kg estimates a plausible burn.
- [ ] Steps-only walk can be saved without duration.
- [ ] Switching type clears incompatible fields (with confirmation if they had values).
- [ ] Saving refreshes the dashboard, steps page, and activity page.

**Validation / edge cases**

- Steps and duration can coexist for walks.
- Distance without duration is allowed; duration without distance is allowed.
- "Other" requires a note (so the entry is meaningful).
- Do not preselect a type that logs nothing.

---

### HT-ACT-02 · MET-based calorie burn calculation

- **Spec:** Health Activity & Fitness Tracking
- **Sub-issue:** MET-based calorie burn calculation
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-ACT-01

**Description**

Estimate burned calories with MET values, using the profile's latest weight.

Formula:

```
kcal = MET × weightKg × durationHours
```

**MET table**

| Type | Low | Moderate | High |
|---|---|---|---|
| walking | 2.5 | 3.5 | 5.0 |
| jogging | 6.0 | 8.0 | 10.0 |
| running | 8.3 | 11.0 | 14.0 |
| cycling | 4.0 | 8.0 | 12.0 |
| gym | 3.5 | 5.0 | 7.0 |
| yoga | 2.0 | 3.0 | 4.0 |
| swimming | 5.0 | 7.0 | 10.0 |
| other | 3.0 | 5.0 | 7.0 |

**Tasks**

- [ ] `lib/health/calculations.ts`: `estimateCaloriesBurned({ type, intensity, durationMin, weightKg })`.
- [ ] Use the latest `BodyMetric.weightKg`; fall back to `HealthProfile.currentWeightKg`; fall back to 70 kg and flag "estimate".
- [ ] Steps-only entries without duration: estimate duration from steps at 100 steps/min, then apply the walking MET? Only if the user asks for "estimate burn"; otherwise store `caloriesBurned = null`.
- [ ] Store the computed value in `ActivityLog.caloriesBurned`; allow manual override.
- [ ] Expose `netCalories = intake - burned` in the dashboard/insight, labeled "net", never used as the primary target.
- [ ] Unit tests for each type/intensity at 70 kg for 30 minutes.

**Acceptance criteria**

- [ ] Running, moderate, 30 min, 70 kg = ~385 kcal (8.3 × 70 × 0.5).
- [ ] Changing weight changes the estimate.
- [ ] Manual override persists exactly.
- [ ] No duration → no auto burn.
- [ ] MET constants live in one table.

**Validation / edge cases**

- These are estimates; label them "Estimated burn".
- MET values are not adjusted for age/sex in v1.
- Do not allow negative or > 10,000 kcal burn per entry.

---

### HT-ACT-03 · Steps detail page

- **Spec:** Health Activity & Fitness Tracking
- **Sub-issue:** Steps detail page
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-ACT-01

**Description**

`/health/steps` is the step-focused view of `ActivityLog` rows that have `steps`.

**Tasks**

- [ ] Server page loads `getStepsDetail(range)`: per-day steps, entries, target, best day, consistency (% days ≥ target).
- [ ] Hero: total steps, daily average, target, progress.
- [ ] Chart: daily bars vs target; highlight the best day.
- [ ] Insight row: 7-day average, best day, days met, current streak.
- [ ] Entries table: date, steps, distance, duration, edit/delete.
- [ ] "+ Add steps" opens the activity dialog preset to `walking` + steps field.
- [ ] Empty state with a single "Log today's steps" action.

**Acceptance criteria**

- [ ] Totals match the dashboard Steps card.
- [ ] Days without steps show 0 and break the streak.
- [ ] Best day and consistency are correct for 7/14/30 days.
- [ ] Edit/delete updates totals and streak.
- [ ] Target comes from `HealthProfile.stepTarget` (default 8,000).

**Validation / edge cases**

- Multiple step entries per day are summed (morning + evening walks).
- A day with 120,000 steps is allowed by the DB but flagged as suspicious in the UI.
- Distance is optional; if absent, show "—", not 0 km.

---

### HT-ACT-04 · Workout detail page

- **Spec:** Health Activity & Fitness Tracking
- **Sub-issue:** Workout detail page
- **Type:** Frontend / Backend
- **Priority:** P1
- **Depends on:** HT-ACT-02

**Description**

`/health/activity` focuses on workouts, active minutes, and burned calories.

**Tasks**

- [ ] Server page loads `getActivityDetail(range)`: per-day burned/active minutes, type breakdown, entries.
- [ ] Hero: workouts count, active minutes, kcal burned, weekly active-minute goal (default 150 min/week).
- [ ] Chart: burned kcal bars + active minutes line (dual axis or two stacked charts).
- [ ] Breakdown: donut or horizontal bars by type.
- [ ] Entries table: date, type, intensity, duration, distance, kcal, edit/delete.
- [ ] "+ Add workout" opens the dialog with no type preselected (or last-used type).
- [ ] Filter chips by type (All, Walking, Running, Gym, Yoga, …) stored in `?type=`.

**Acceptance criteria**

- [ ] Totals match the dashboard Workouts card.
- [ ] Type filter changes the list, hero, and chart.
- [ ] Active minutes exclude step-only entries with no duration.
- [ ] Burned calories are labeled as estimates.
- [ ] Empty state and 30-day range render correctly.

**Validation / edge cases**

- A workout with 0 duration is rejected.
- Swimming distance is in km; do not imply laps.
- Multiple workouts per day are allowed and summed.

---

### HT-ACT-05 · Activity validation and consistency rules

- **Spec:** Health Activity & Fitness Tracking
- **Sub-issue:** Activity validation and consistency rules
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-ACT-01, HT-VALID-02

**Description**

Prevent impossible or misleading data while keeping logging flexible.

**Tasks**

- [ ] Zod schema: `type` enum, `logDate` ≤ today, `steps` 0–100,000 (integer), `durationMin` 1–1,440, `distanceKm` 0–500, `intensity` enum, `caloriesBurned` 0–10,000, `notes` ≤ 300.
- [ ] Require at least one of `steps` / `durationMin`.
- [ ] Cross-field rule: implied speed `distanceKm / (durationMin / 60)` ≤ 40 km/h for walking/jogging/running and ≤ 80 km/h for cycling; otherwise reject.
- [ ] Cross-field rule: steps > 0 and duration > 0 implies cadence ≤ 300 steps/min; warn above 220.
- [ ] `other` requires notes.
- [ ] Server clamps/rounds integers; never stores decimals for steps/duration.
- [ ] Unit tests for speed, cadence, and required-field combinations.

**Acceptance criteria**

- [ ] 10 km in 5 minutes is rejected with a readable message.
- [ ] An entry with neither steps nor duration is rejected.
- [ ] Valid step-only and duration-only entries pass.
- [ ] Warnings do not block the save.
- [ ] Errors surface inline in the dialog.

**Validation / edge cases**

- Treadmill/indoor activities may have duration without distance; that is valid.
- Distance can be auto-filled from steps for walking but remains editable.
- Do not require intensity for step-only logs.

---

### HT-ACT-06 · Edit, delete, and daily merge behavior

- **Spec:** Health Activity & Fitness Tracking
- **Sub-issue:** Edit, delete, and daily merge behavior
- **Type:** Frontend / Backend
- **Priority:** P1
- **Depends on:** HT-ACT-05

**Description**

Activity rows are independent events, but users expect day-level totals. Provide predictable edit/delete and an optional merge for fragmented logs.

**Tasks**

- [ ] `updateActivity` and `deleteActivity` server actions with ownership checks and recalculation of manual values.
- [ ] Edit dialog reuses `ActivityLogDialog` in edit mode.
- [ ] Delete confirmation + undo toast (re-insert payload) like nutrition entries.
- [ ] "Merge today's step entries" action on the steps page when ≥ 2 step-only rows exist:
  - sum steps, duration, distance
  - recompute burn if auto
  - delete the merged rows in one transaction
- [ ] Refresh dashboard + steps + activity after mutations.
- [ ] Prevent merging when any row is a workout with non-step data.

**Acceptance criteria**

- [ ] Editing a workout's duration recalculates auto burn (unless manually overridden).
- [ ] Deleting the only entry returns the day to 0.
- [ ] Merge produces one row with correct sums and no orphan rows.
- [ ] Undo restores the deleted/merged rows.
- [ ] No stale totals.

**Validation / edge cases**

- If a manually overridden burn is deleted/merged, keep the manual value on the merged row only when all merged rows share it; otherwise recompute.
- Merge is disabled for future dates.
- Undo after navigation is out of scope.

## 4. Out of scope

- GPS tracking or live workout sessions.
- Wearable/Google Fit/Apple Health sync.
- Exercise calorie databases per machine/setting.
- Strength-training volume tracking.

## 5. Definition of done

- [ ] Steps and workout logging work from dashboard and detail pages.
- [ ] MET burn estimates are tested and labeled as estimates.
- [ ] Both detail pages match dashboard totals.
- [ ] Validation rejects impossible values.
- [ ] Edit, delete, undo, and merge behave correctly.
