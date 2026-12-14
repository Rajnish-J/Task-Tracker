---
spec: "Health Activity & Fitness Tracking"
slug: health-activity
module: health
status: done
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

- [x] `components/health/activity-log-dialog.tsx`: _(`ActivityLogDialog` for adding, `ActivityEditDialog` for editing)_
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
- [x] Smart defaults: steps type → only steps; workout type → duration + intensity. _(intensity also appears once a walk gets a duration; gym and yoga have no distance)_
- [x] Edit mode hydrates the row.
- [x] Mobile-friendly sheet layout. _(full-height sheet below `sm`, like the meal dialog)_

**Acceptance criteria**

- [x] A 30-minute jog at 70 kg estimates a plausible burn. _(280 kcal at moderate)_
- [x] Steps-only walk can be saved without duration.
- [x] Switching type clears incompatible fields (with confirmation if they had values). _(an inline "Switch and clear / Keep" prompt)_
- [x] Saving refreshes the dashboard, steps page, and activity page. _(`revalidatePath("/health", "layout")` + `router.refresh()`)_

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

- [x] `lib/health/calculations.ts`: `estimateCaloriesBurned({ type, intensity, durationMin, weightKg })`.
- [x] Use the latest `BodyMetric.weightKg`; fall back to `HealthProfile.currentWeightKg`; fall back to 70 kg and flag "estimate". _(`resolveBurnWeight`; the dialog names the source)_
- [x] Steps-only entries without duration: estimate duration from steps at 100 steps/min, then apply the walking MET? Only if the user asks for "estimate burn"; otherwise store `caloriesBurned = null`. _(opt-in "Estimate burn from steps", at the moderate walking MET)_
- [x] Store the computed value in `ActivityLog.caloriesBurned`; allow manual override. _(new `caloriesBurnedManual` column, migration 0008)_
- [x] Expose `netCalories = intake - burned` in the dashboard/insight, labeled "net", never used as the primary target. _(a "Net calories" insight)_
- [x] Unit tests for each type/intensity at 70 kg for 30 minutes.

**Acceptance criteria**

- [x] Running, moderate, 30 min, 70 kg = ~385 kcal (11.0 × 70 × 0.5). _(the draft said 8.3, which is running at low intensity and gives 291 kcal)_
- [x] Changing weight changes the estimate.
- [x] Manual override persists exactly.
- [x] No duration → no auto burn.
- [x] MET constants live in one table. _(`MET_TABLE`)_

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

- [x] Server page loads `getStepsDetail(range)`: per-day steps, entries, target, best day, consistency (% days ≥ target). _(`getActivityLogs` + `summarizeSteps`; see §6)_
- [x] Hero: total steps, daily average, target, progress.
- [x] Chart: daily bars vs target; highlight the best day.
- [x] Insight row: 7-day average, best day, days met, current streak.
- [x] Entries table: date, steps, distance, duration, edit/delete.
- [x] "+ Add steps" opens the activity dialog preset to `walking` + steps field. _(also `?add=steps`)_
- [x] Empty state with a single "Log today's steps" action.

**Acceptance criteria**

- [x] Totals match the dashboard Steps card. _(both use `summarizeSteps` over the same rows)_
- [x] Days without steps show 0 and break the streak.
- [x] Best day and consistency are correct for 7/14/30 days.
- [x] Edit/delete updates totals and streak.
- [x] Target comes from `HealthProfile.stepTarget` (default 8,000).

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

- [x] Server page loads `getActivityDetail(range)`: per-day burned/active minutes, type breakdown, entries. _(`getActivityLogs` + `summarizeActivity`)_
- [x] Hero: workouts count, active minutes, kcal burned, weekly active-minute goal (default 150 min/week). _(the goal ring covers the last 7 days)_
- [x] Chart: burned kcal bars + active minutes line (dual axis or two stacked charts). _(dual axis)_
- [x] Breakdown: donut or horizontal bars by type. _(horizontal bars)_
- [x] Entries table: date, type, intensity, duration, distance, kcal, edit/delete.
- [x] "+ Add workout" opens the dialog with no type preselected (or last-used type). _(the last type saved from it, kept in localStorage; also `?add=workout`)_
- [x] Filter chips by type (All, Walking, Running, Gym, Yoga, …) stored in `?type=`.

**Acceptance criteria**

- [x] Totals match the dashboard Workouts card.
- [x] Type filter changes the list, hero, and chart. _(the breakdown stays whole, with the other types dimmed)_
- [x] Active minutes exclude step-only entries with no duration.
- [x] Burned calories are labeled as estimates.
- [x] Empty state and 30-day range render correctly.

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

- [x] Zod schema: `type` enum, `logDate` ≤ today, `steps` 0–100,000 (integer), `durationMin` 1–1,440, `distanceKm` 0–500, `intensity` enum, `caloriesBurned` 0–10,000, `notes` ≤ 300. _(`activityLogSchema`; the same bounds are DB CHECKs, migration 0008)_
- [x] Require at least one of `steps` / `durationMin`. _(workout types require a duration)_
- [x] Cross-field rule: implied speed `distanceKm / (durationMin / 60)` ≤ 40 km/h for walking/jogging/running and ≤ 80 km/h for cycling; otherwise reject.
- [x] Cross-field rule: steps > 0 and duration > 0 implies cadence ≤ 300 steps/min; warn above 220.
- [x] `other` requires notes.
- [x] Server clamps/rounds integers; never stores decimals for steps/duration.
- [x] Unit tests for speed, cadence, and required-field combinations.

**Acceptance criteria**

- [x] 10 km in 5 minutes is rejected with a readable message.
- [x] An entry with neither steps nor duration is rejected.
- [x] Valid step-only and duration-only entries pass.
- [x] Warnings do not block the save.
- [x] Errors surface inline in the dialog.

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

- [x] `updateActivity` and `deleteActivity` server actions with ownership checks and recalculation of manual values. _(auto burns are recalculated; manual ones kept)_
- [x] Edit dialog reuses `ActivityLogDialog` in edit mode. _(`ActivityEditDialog` shares its form)_
- [x] Delete confirmation + undo toast (re-insert payload) like nutrition entries. _(signed token, `restoreActivity`)_
- [x] "Merge today's step entries" action on the steps page when ≥ 2 step-only rows exist:
  - sum steps, duration, distance
  - recompute burn if auto
  - delete the merged rows in one transaction
- [x] Refresh dashboard + steps + activity after mutations.
- [x] Prevent merging when any row is a workout with non-step data. _(only walking/jogging/running rows with steps merge)_

**Acceptance criteria**

- [x] Editing a workout's duration recalculates auto burn (unless manually overridden).
- [x] Deleting the only entry returns the day to 0.
- [x] Merge produces one row with correct sums and no orphan rows.
- [x] Undo restores the deleted/merged rows.
- [x] No stale totals.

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

- [x] Steps and workout logging work from dashboard and detail pages. _(the Steps and Workouts cards each have a `+`)_
- [x] MET burn estimates are tested and labeled as estimates.
- [x] Both detail pages match dashboard totals.
- [x] Validation rejects impossible values.
- [x] Edit, delete, undo, and merge behave correctly.

## 6. Implementation notes

1. **Migration 0008** (`drizzle/0008_health_activity.sql`, applied by `npm run db:health`):
   - It adds `ActivityLog.caloriesBurnedManual` (boolean, default false). False means `caloriesBurned` is the server's estimate, or null; true means the user typed it.
   - It replaces the non-negative CHECK with the bounds from `HEALTH_LIMITS.activity`: steps 0–100,000, duration 1–1,440 min, distance 0–500 km and burn 0–10,000 kcal.
   - A new CHECK requires steps or a duration.
   - The apply script lists the 0008 rollback.
2. **One form, fields by type.**
   - Walking, jogging and running take steps and/or a duration.
   - Cycling, gym, yoga, swimming and other need a duration. Other also needs a note.
   - Gym and yoga have no distance.
   - Intensity shows for workouts, and for a walk once it has a duration. A steps-only entry stores "moderate" without asking.
   - Steps and minutes are rounded to whole numbers, and distance to two decimals.
3. **Burn.**
   - `MET_TABLE` in `lib/health/calculations.ts` is the only MET table.
   - The server computes the burn in the mutation, from the latest weigh-in, then `HealthProfile.currentWeightKg`, then 70 kg. The dialog's preview uses the same `getBurnWeight` and names the source.
   - A typed value is stored exactly and kept on edit. Clearing it ("Auto") goes back to the estimate. Edits recalculate an automatic burn with the current weight.
   - A steps-only walk gets a burn only through the opt-in "Estimate burn from steps": steps ÷ 100 minutes at the moderate walking MET. `wasEstimatedFromSteps` recognises such a row later (no duration, a burn, not manual), so edits and merges keep estimating it.
   - The draft's acceptance criterion said "8.3 × 70 × 0.5 ≈ 385". 8.3 is running at low intensity (291 kcal). The table's moderate running MET is 11.0, which gives 385. The criterion above now says 11.0.
4. **Net calories** is a fourth dashboard insight, "Net calories": eaten minus the estimated burn, over the last 7 days. The calorie target and the Calories line still count intake only.
5. **One loader, two summaries.** `getActivityLogs(from, to)` loads the rows, and the pure `summarizeSteps` and `summarizeActivity` (`lib/health/activity.ts`) derive everything else, for the pages and the dashboard cards alike.
   - The pages load 30 days of history (`stepHistoryFrom`), so the 7-day average, the streak and the weekly minutes see past a short range.
   - Entries on the same day are summed.
   - The streak counts days at or above the target, back from today. Today counts as in progress, so an unfinished today doesn't break it. It shows "30+" when it reaches the loaded history.
   - Of tied days, the latest is the best day. A day above 100,000 steps is flagged.
6. **Workouts are entries with a duration.**
   - Steps-only walks add no active minutes and are listed on the steps page.
   - The `?type=` filter changes the list, the hero and the chart; the breakdown stays whole and dims the other types.
   - The weekly goal (150 min) ring covers the last 7 days.
   - "+ Add workout" opens on the type last saved from it, kept in localStorage.
7. **Consistency rules** live in the pure `checkActivityConsistency`, for spec 10's HT-VALID-02 to adopt.
   - Speeds above 40 km/h on foot or 80 km/h cycling are rejected. Swimming and indoor types have no limit.
   - Cadence above 300 steps/min is rejected; above 220 it is saved with a warning. The dialog shows the warning live, and the save toast repeats it.
   - `activityLogSchema` applies the rejections to the distance or steps field, so they show inline from the client and from the server.
8. **Delete and undo.**
   - Activity writes take `pg_advisory_xact_lock(hashtext('health-activity:' || userId))`.
   - Delete asks for confirmation and returns an HMAC-signed `kind: "activity"` token holding the exact row. The token is bound to the user and expires after 2 minutes, and no other kind of token is accepted in its place.
   - `restoreActivity` re-inserts the row with its id and timestamps, so a second Undo does nothing.
9. **Merge.**
   - "Merge today's N step entries" shows on the steps page when today has two or more steps-only rows (walking, jogging or running, with steps). The client sends the ids it shows; if any has changed, nothing is merged.
   - One transaction inserts the merged row and deletes the originals. Steps, durations and distances are summed; mixed types become walking and mixed intensities moderate; notes are joined.
   - A manual burn is kept only when every row has the same manual value; otherwise the burn is recalculated.
   - A merge is refused for workouts, a single row, future dates, or a result past a bound or the cadence rule. The usual cause of a cadence refusal is untimed steps added to a short timed walk, and the message says so.
   - Undo removes the merged row and restores the originals.
10. **Dashboard.** Spec 8's card grid doesn't exist yet, so the Steps and Workouts cards sit next to the Water card. Each card links to its page for the same range and has a separate `+` that opens the dialog.
11. **Out of scope, as the spec says:** GPS and live sessions, wearable sync, per-machine calorie data, and strength-training volume.

### Verified

- `npm test` passes: 258 tests, 63 of them new (59 in `activity.test.ts`, 3 activity undo-token tests and 1 net-calories insight test).
- `npx tsc --noEmit` and `npm run build` pass. `npm run lint` shows only the existing warning in `team-management-view.tsx`.
- `npm run db:health` applied 0008 to the dev DB, and a second run skipped every statement. `npm run db:health:verify` passes, including new checks that a 0-minute workout and a row with neither steps nor duration are rejected.
- A dev-DB script ran the mutation cores with two temporary users, deleted afterwards, and passed 30/30 checks:
  - A steps-only walk was saved without a burn.
  - The opt-in estimate gave 245 kcal for 6,000 steps, and a moderate 30-minute run 385 kcal.
  - A manual 321 kcal was kept through an edit, while an automatic burn was recalculated (770 kcal for 60 minutes).
  - An 80 kg weigh-in changed the estimate (440 kcal).
  - The other user couldn't edit, delete, merge or use an undo token.
  - A future date, 10 km in 5 minutes, and neither steps nor duration were rejected. The DB rejected a 2,000-minute workout.
  - Delete followed by Undo restored the exact row, and a second Undo did nothing.
  - Merging a workout was refused, and a merge that broke the cadence rule was refused without changing anything.
  - Merging three walks gave one row of 16,500 steps, 60 minutes and 2 km, with no orphan rows. Undo restored all three.
- With a real session on the production build, `/health`, `/health/steps` and `/health/activity` returned 200 at 1d, 7d and 30d, as did `?type=running`, `?type=bogus` (shown as All), `?add=steps` and `?add=workout`, with no error markers. The temporary account was deleted afterwards.
- Cards and pages showed the same totals:
  - Steps: 9,000 today; a 2,571 daily average over 7 days; 600 over 30 days.
  - Workouts: 2, 3 and 4.
  - Estimated burn: 648, 1,208 and 1,418 kcal.
  - Weekly ring: 90% (135 of 150 minutes).
- Still to click through in a browser during review:
  - the dialog's type switching and the clear prompt, the burn preview, "Auto", "Estimate burn from steps" and the distance suggestion
  - inline errors and the cadence warning
  - delete, merge and both Undo actions
  - the cards' two tab stops
  - chart rendering, the filter chips' horizontal scroll and the phone sheet layout
