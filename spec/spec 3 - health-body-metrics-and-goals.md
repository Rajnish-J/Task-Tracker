---
spec: "Health Body Metrics & Goals"
slug: health-body-metrics-and-goals
module: health
status: draft
branch: feat/health-tracker
order: 3
depends_on: ["health-database-and-data-model"]
---

# Spec: Health Body Metrics & Goals

## 1. Context & goals

Everything the dashboard compares against — calorie target, macros, water, steps, weight goal — comes from the profile and its calculated targets. This spec covers:

- First-run onboarding.
- The target calculation engine.
- Weight and body measurement logging.
- The weight detail page.
- `/health/settings` for edits.

The audience is a 25–30-year-old man trying to lose or maintain weight, but the formulas work for any adult profile.

## 2. Onboarding flow

```
/health/onboarding
  Step 1  About you   → date of birth, sex, height, current weight
  Step 2  Your goal   → lose / maintain / gain, target weight, weekly rate
  Step 3  Activity    → sedentary / light / moderate / active / very active
  Step 4  Targets     → calculated preview, editable overrides
  Finish              → save profile + first weight metric, go to /health
```

If the profile is incomplete, the health layout redirects here (spec 2). A "Skip for now" is **not** provided for required fields; all four steps are required to finish.

## 3. Calculation engine

`lib/health/calculations.ts`

```
BMR (Mifflin-St Jeor)
  male:   10 × kg + 6.25 × cm − 5 × age + 5
  female: 10 × kg + 6.25 × cm − 5 × age − 161
  other:  average of male/female

TDEE = BMR × activity factor
  sedentary 1.2 · light 1.375 · moderate 1.55 · active 1.725 · very_active 1.9

Goal delta
  lose:    −(weeklyRateKg × 7700 / 7)
  maintain: 0
  gain:    +(weeklyRateKg × 7700 / 7)

calorieTarget = clamp(TDEE + delta, floor, TDEE + 1000)
floor = 1500 male / 1200 female / 1200 other
```

Defaults when the user does not override:

- Protein: 30% of calories ÷ 4
- Carbs: 40% of calories ÷ 4
- Fat: 30% of calories ÷ 9
- Fiber: 14 g per 1,000 kcal
- Sugar limit: 10% of calories ÷ 4
- Water: 35 ml × current weight kg, clamped 1,500–5,000 ml
- Steps: 8,000 (10,000 when goal is lose)

All outputs are rounded to whole grams/ml; calories to the nearest 10.

## 4. Sub-issues

### HT-METRIC-01 · Onboarding wizard

- **Spec:** Health Body Metrics & Goals
- **Sub-issue:** Onboarding wizard
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-DB-02

**Description**

A four-step wizard that creates the profile and the first body metric.

**Tasks**

- [ ] `app/(workspace)/(health)/(setup)/health/onboarding/page.tsx` (the `(setup)` group, outside the `(app)` layout's onboarding redirect; see spec 2 notes) (server) loads any partial profile and renders the client wizard.
- [ ] `components/health/onboarding-wizard.tsx`:
  - stepper with back/next, progress indicator, keyboard support
  - Step 1: DOB (date picker, must imply age 13–120), sex, height cm, current weight kg
  - Step 2: goal, target weight, weekly rate (0.25 / 0.5 / 0.75 / 1.0 kg)
  - Step 3: activity level cards with descriptions
  - Step 4: calculated targets with editable fields and a "Recalculate" reset
  - Finish button with `SubmitButton`
- [ ] Client-side validation per step; cannot advance with invalid input.
- [ ] Server action `saveOnboarding(formData)`:
  - Zod parse everything
  - upsert `HealthProfile` (idempotent)
  - insert/upsert today's `BodyMetric`
  - set `onboardingCompletedAt`
  - redirect `/health`
- [ ] Preserve entered values on a server validation error (return field errors or use a client-side store).
- [ ] Redirect to `/health` if onboarding is already complete.
- [ ] Set `HEALTH_ONBOARDING_REQUIRED = true` in `app/(workspace)/(health)/(app)/layout.tsx` so incomplete profiles are sent to the wizard (spec 2 left it off).

**Acceptance criteria**

- [ ] Completing the wizard creates exactly one profile and one body metric.
- [ ] Refreshing mid-wizard does not lose the saved profile (but wizard progress may restart).
- [ ] Invalid age/height/weight blocks progression with inline messages.
- [ ] Finish lands on a dashboard with targets populated.
- [ ] Completing twice does not duplicate rows.

**Validation / edge cases**

- `dateOfBirth` is stored as a date, not an age, so targets age correctly over time.
- Users outside 13–120 are rejected.
- Height 100–250 cm, weight 20–400 kg, target weight 30–300 kg.
- Goal "maintain" ignores target weight/weekly rate for the delta but may still show a target.

---

### HT-METRIC-02 · Target calculation and persistence

- **Spec:** Health Body Metrics & Goals
- **Sub-issue:** Target calculation and persistence
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-METRIC-01

**Description**

A pure, tested calculation module used by onboarding, settings, and the weight page.

**Tasks**

- [ ] Implement `calculateAge(dateOfBirth, today)` — calendar-accurate.
- [ ] Implement `calculateBmr`, `calculateTdee`, `calculateCalorieTarget`, `calculateMacroTargets`, `calculateWaterTarget`, `calculateStepTarget`.
- [ ] `calculateHealthTargets(profile)` returns the full target object.
- [ ] Persist targets in `HealthProfile` when the user saves or explicitly recalculates.
- [ ] Recalculate hints: when weight changes by ≥ 2 kg, show "Recalculate targets?" on settings/weight pages. Do not auto-overwrite manual overrides.
- [ ] Store the source of each target? Keep it simple in v1: targets are always numbers; overrides win until "Recalculate" is pressed.
- [ ] Unit tests with known cases:
  - 28-year-old male, 175 cm, 78 kg, moderate → BMR 1,734, TDEE 2,688
  - same, lose 0.5 kg/week → target ~2,138
  - female equivalent
  - floor clamping

**Acceptance criteria**

- [ ] Formulas match the documented constants within rounding.
- [ ] Targets are positive integers.
- [ ] Clamping prevents unsafe deficits.
- [ ] Recalculation is explicit, not silent.
- [ ] Tests cover age boundaries and missing weight.

**Validation / edge cases**

- Missing current weight → use target weight, flagged "estimated".
- Age 0 or invalid DOB → block save.
- Very high activity × obese weight can exceed 6,000 kcal; cap the display with a warning.
- Goal delta must never exceed ±1,000 kcal/day.

---

### HT-METRIC-03 · Weight and body measurement logging

- **Spec:** Health Body Metrics & Goals
- **Sub-issue:** Weight and body measurement logging
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-DB-05

**Description**

Weight is the primary progress signal. Optional measurements add context without complicating the form.

**Tasks**

- [ ] `components/health/body-metric-dialog.tsx`:
  - date (default today, max today)
  - weight kg (required, step 0.1)
  - optional body fat %, waist, chest, hip cm
  - notes
  - prefill from the latest metric when adding today
- [ ] Server actions: `saveBodyMetric(formData)` (upsert by userId+logDate) and `deleteBodyMetric(id)`.
- [ ] Update `HealthProfile.currentWeightKg` when the new metric is the latest by date.
- [ ] Show a "weight change" toast: `−0.4 kg since last entry`.
- [ ] Validation: weight 20–400 kg, body fat 1–70%, waist/chest/hip 30–250 cm, date not future.
- [ ] Add the dialog to the dashboard Weight card, weight page, and settings.

**Acceptance criteria**

- [ ] Saving today's weight twice updates the same row.
- [ ] Saving a past date does not change `currentWeightKg` if a newer metric exists.
- [ ] Optional fields can be blank and display as "—".
- [ ] Deleting a metric falls back to the next latest for `currentWeightKg`.
- [ ] History is ordered by date.

**Validation / edge cases**

- Two entries for the same day: upsert, do not duplicate.
- Weight with one decimal; reject `0` and text.
- Unit system metric only; label kg/cm.
- Body fat is optional and never required.

---

### HT-METRIC-04 · Weight detail page

- **Spec:** Health Body Metrics & Goals
- **Sub-issue:** Weight detail page
- **Type:** Frontend / Backend
- **Priority:** P0
- **Depends on:** HT-METRIC-03

**Description**

`/health/weight` shows progress toward the target weight over the selected range.

**Tasks**

- [ ] Server page loads:
  - metrics in range (plus the last metric before the range for a starting point)
  - latest weight, start weight, change
  - target weight and goal
  - BMI (optional secondary)
- [ ] `components/health/weight-detail-view.tsx`:
  - hero: latest weight, change since start, remaining to goal
  - line chart with weight line, target reference line, optional 7-day moving average
  - "Add weigh-in" button
  - history table: date, weight, body fat, waist, change, delete
- [ ] Empty state: "Log your first weigh-in".
- [ ] Range filter applies; target line always shows even if the range is short.
- [ ] Insight: weekly rate based on first vs last metric in the range, and whether it matches `weeklyRateKg`.

**Acceptance criteria**

- [ ] Latest weight matches the dashboard card.
- [ ] Target line and remaining-to-goal are correct.
- [ ] Change is signed (−/+).
- [ ] Adding a weigh-in updates the chart without reload.
- [ ] 1-day range shows a single point (dot, not a broken line).

**Validation / edge cases**

- Do not connect a single point with a line; render a dot.
- BMI is informational, not a target.
- If only one metric exists, change is "—".
- If target weight is null, hide the target line and remaining.

---

### HT-METRIC-05 · Health settings page

- **Spec:** Health Body Metrics & Goals
- **Sub-issue:** Health settings page
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-METRIC-02, HT-METRIC-03

**Description**

`/health/settings` is the control center for profile, targets, units, and data import.

**Tasks**

- [ ] Sections:
  - **Profile**: DOB, sex, height, current weight (link to add weigh-in)
  - **Goal**: lose/maintain/gain, target weight, weekly rate
  - **Activity level**
  - **Targets**: calorie, protein, carbs, fat, fiber, sugar limit, water, steps — each editable with a "Recalculate" button
  - **Units**: metric (imperial reserved)
  - **Data**: link to `/health/settings/foods`, export all health data (CSV/JSON) if feasible
- [ ] Use `ActionForm` + server action `updateHealthSettings(formData)`; one section per form or one combined form with clear save buttons.
- [ ] Show recalculated values after saving (revalidate).
- [ ] Confirm before replacing manual targets with recalculated ones.
- [ ] Warn when the calorie target is below the safe floor.
- [ ] Provide "Delete all health data" with a typed confirmation? Mark as optional/danger-zone, or out of scope for v1.

**Acceptance criteria**

- [ ] Editing a target persists and changes the dashboard.
- [ ] "Recalculate" shows a preview before applying.
- [ ] Changing goal/weight/activity recalculates only after confirmation.
- [ ] Import link navigates to the food import page.
- [ ] Validation errors are inline and readable.

**Validation / edge cases**

- Manual targets must still respect safety floors and positive values.
- Changing DOB that implies an age outside 13–120 is rejected.
- Settings must be personal-only; no team path.
- Keep the form usable on mobile (stacked sections).

---

### HT-METRIC-06 · Goal progress and insights on the dashboard

- **Spec:** Health Body Metrics & Goals
- **Sub-issue:** Goal progress and insights on the dashboard
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-METRIC-04, HT-DASH-02

**Description**

Turn raw metrics into a clear "am I on track?" summary.

**Tasks**

- [ ] Add a `GoalProgress` card/panel above the chart grid:
  - current weight → target weight progress bar
  - current pace vs planned `weeklyRateKg`
  - days remaining estimate at the current pace
  - a neutral status chip: On track / Ahead / Behind
- [ ] Add 2–3 insight lines:
  - average daily calories vs target
  - average steps vs target
  - hydration consistency
- [ ] Never shame the user; copy is neutral and non-medical.
- [ ] If there is insufficient data (< 2 weigh-ins or < 3 days), show "Not enough data yet".
- [ ] Link to `/health/weight` and `/health/settings`.

**Acceptance criteria**

- [ ] Pace calculation uses actual weight change over elapsed days.
- [ ] Days remaining is not shown when pace is 0 or moving away from the goal.
- [ ] Status chip is not driven by a single day.
- [ ] Works with maintain goal (shows range instead of target).
- [ ] No division by zero.

**Validation / edge cases**

- Use the latest weigh-in per day to avoid noise.
- Guard against water-weight spikes by comparing 7-day averages when ≥ 14 days exist.
- This is motivational, not medical advice; include a short disclaimer.

## 5. Out of scope

- Imperial units and conversion UI.
- Body-fat estimation from circumference.
- Medical conditions, pregnancy, or clinical diet plans.
- Progress photos.

## 6. Definition of done

- [ ] Onboarding creates a valid profile and targets.
- [ ] Calculation engine is unit-tested against known values.
- [ ] Weight logging upserts per day and updates `currentWeightKg` correctly.
- [ ] Weight page and settings page are complete.
- [ ] Dashboard goal panel reflects real pace.
- [ ] Every target used by specs 4-8 comes from this spec.
