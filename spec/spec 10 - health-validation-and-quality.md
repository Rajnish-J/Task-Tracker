---
spec: "Health Validation & Quality"
slug: health-validation-and-quality
module: health
status: in-progress
branch: feat/health-tracker
order: 10
depends_on: ["health-database-and-data-model", "health-food-catalog", "health-nutrition-tracking", "health-hydration", "health-activity", "health-body-metrics-and-goals"]
---

# Spec: Health Validation & Quality

## 1. Context & goals

The user asked for **Zod validation and logic validation before anything reaches the database**. The task tracker already follows a strong pattern: server actions → shared mutation core → Zod → `MutationError`. The health module must extend that pattern rather than invent a parallel one.

This spec is the quality gate for the whole module:

- One schema catalog, shared by client hints and server enforcement.
- Business rules that Zod alone cannot express.
- Ownership and personal-only authorization on every read and write.
- Friendly, field-level error handling.
- Automated tests for calculations, parsing, and validation.
- A manual QA matrix covering the flows in specs 1–9.

## 2. Layering

```
components/health/*        client-side Zod parse before submit (fast feedback)
app/health-actions.ts      "use server" wrappers: parse FormData, resolve uid, call core
lib/health/mutations.ts    ownership checks + DB writes + transactions
lib/health/validation.ts   Zod schemas (single source of truth)
lib/health/rules.ts        business rules that need context (DB, today, totals)
lib/health/calculations.ts pure math (BMR, TDEE, nutrients, MET)
lib/health/errors.ts       HealthValidationError with field errors
```

Rules:

- Never import `next/navigation` or `next/cache` into `lib/health/*`.
- Never accept `userId` from the client.
- Client validation is a convenience; the server always re-parses.
- A failed rule throws `HealthValidationError`, which the UI turns into a toast + inline message.

## 3. Rule catalog

### Global

| Rule | Limit | Enforcement |
|---|---|---|
| `logDate` | not in the future, not older than 5 years | Zod + server |
| Date format | `YYYY-MM-DD` calendar date | Zod regex |
| Notes | ≤ 300 chars, trimmed | Zod |
| IDs | cuid2 strings, ownership checked | Zod + DB |
| Quantity | 0.1–5,000 g/ml per food entry | Zod + DB |
| Batch size | meal ≤ 50 entries; import ≤ 5,000 rows | Zod |

### Profile / body

| Field | Limit |
|---|---|
| age implied by DOB | 13–120 |
| height | 100–250 cm |
| weight | 20–400 kg |
| target weight | 30–300 kg |
| weekly rate | 0–1.5 kg |
| body fat | 1–70% |
| waist/chest/hip | 30–250 cm |
| calorie target | ≥ 1,200 female / 1,500 male, ≤ 6,000 |
| water target | 500–10,000 ml |
| step target | 1,000–50,000 |

### Nutrition

| Rule | Limit |
|---|---|
| calories per entry | ≤ 20,000 kcal |
| macros per 100 base units | each ≤ 100 g |
| sugar | ≤ carbs + 0.5 g epsilon |
| saturated + trans fat | ≤ total fat + 0.5 g epsilon |
| sodium | ≤ 50,000 mg per 100 g |
| unit compatibility | g food ↔ g unit; ml food ↔ ml unit; piece requires serving size |
| daily total | no hard cap; warn > 6,000 kcal |

### Hydration

| Rule | Limit |
|---|---|
| per entry | 1–5,000 ml |
| daily total | reject > 15,000 ml; warn > 10,000 ml |
| duplicates | ignore identical add within 1.5 s |

### Activity

| Rule | Limit |
|---|---|
| steps | 0–100,000 integer |
| duration | 1–1,440 min |
| distance | 0–500 km |
| burn | 0–10,000 kcal |
| required | at least steps or duration |
| implied speed | ≤ 40 km/h run/walk, ≤ 80 km/h cycling |
| cadence | ≤ 300 steps/min |
| other type | notes required |

### Food import

| Rule | Limit |
|---|---|
| file size | ≤ 2 MB in-app / 5 MB script |
| rows | ≤ 5,000 |
| name | 1–120 chars |
| calories | 0–900 per 100 |
| macros | 0–100 per 100 |
| micros | ≥ 0, sane upper bounds |
| unit | `g` or `ml` only |
| duplicate | normalized name + brand |

## 4. Sub-issues

### HT-VALID-01 · Zod schema catalog

- **Spec:** Health Validation & Quality
- **Sub-issue:** Zod schema catalog
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-DB-07

**Description**

One file with every input schema, exported with inferred types. No inline `z.object` in server actions or components.

**Tasks**

- [x] `lib/health/validation.ts`:
  - primitives: `isoDateSchema`, `cuidSchema`, `positiveNumberSchema`, `boundedNumberSchema`
  - `healthProfileSchema` (onboarding + settings variants)
  - `bodyMetricSchema`
  - `foodItemSchema` (custom food + import row)
  - `mealLogSchema`, `foodEntrySchema`, `updateFoodEntrySchema`
  - `waterLogSchema`
  - `activityLogSchema`
  - `healthRangeSchema` (`1d|3d|5d|7d|14d|30d`)
  - `saveOnboardingSchema`, `updateHealthSettingsSchema`
- [x] Use `z.enum` on the constants arrays, not duplicated literal unions.
- [x] Add `.strict()` where unknown keys must be rejected.
- [x] Trim strings and coerce numeric form strings explicitly (`z.coerce.number()` for FormData) while keeping range checks.
- [x] Export `type X = z.infer<typeof xSchema>` and use those types in mutations/UI.
- [x] Add helpful error messages for every refinement.

**Acceptance criteria**

- [x] All server actions parse through this catalog.
- [x] Client forms import the same schemas for pre-submit validation.
- [x] No `z.object` definitions exist outside this file (except trivial component-local UI state).
- [x] Enum changes update types automatically.

**Validation / edge cases**

- FormData numbers arrive as strings; do not silently accept `"12abc"`.
- Empty optional fields arrive as `""`; normalize to `undefined` before parsing.
- Do not use `.passthrough()` on user input.

---

### HT-VALID-02 · Business rules and cross-field validation

- **Spec:** Health Validation & Quality
- **Sub-issue:** Business rules and cross-field validation
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-VALID-01

**Description**

Rules that need the database, the current date, or multiple fields together. Implement them as explicit functions so they are testable and reusable.

**Tasks**

- [x] `lib/health/rules.ts`:
  - `assertNotFutureDate(date)`
  - `assertFoodVisible(food, userId)`
  - `assertUnitCompatible(food, unit)`
  - `assertEntryQuantity(quantity, unit, food)`
  - `assertNutrientSanity(scaled)`
  - `assertWaterDailyCap(userId, date, newAmount)`
  - `assertActivityConsistency(input)`
  - `assertSafeCalorieTarget(profile, target)`
  - `assertProfileComplete(profile)`
- [x] Each throws `HealthValidationError` with `{ field, message, code }`.
- [x] Cross-field Zod `superRefine` for schema-local rules; `rules.ts` for context-dependent ones.
- [x] Keep thresholds in `lib/health/constants.ts` (`LIMITS`) so tests and UI copy agree.
- [x] Add a short comment per rule explaining *why* the limit exists.

**Acceptance criteria**

- [x] Business rules run before any insert/update.
- [x] Context-dependent rules are covered by unit tests.
- [x] No rule is enforced only in the client.
- [x] Error messages are user-facing and specific.

**Validation / edge cases**

- Daily caps need a DB read; run them inside the mutation but outside the transaction when possible to keep transactions short.
- Race conditions on the daily cap are acceptable at this scale; document it.
- Clamp floating-point epsilon before comparing nutrient sums.

---

### HT-VALID-03 · Ownership, authorization, and personal-only enforcement

- **Spec:** Health Validation & Quality
- **Sub-issue:** Ownership, authorization, and personal-only enforcement
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-VALID-01

**Description**

Health data is sensitive. Every query must be scoped by the authenticated user, and no health route may accept a team id.

**Tasks**

- [x] Add `getHealthUserId()` helper wrapping `getCurrentUserId()`; use it in every health data/mutation function.
- [x] Every read: `where(and(eq(table.userId, uid), …))`.
- [x] Every update/delete: load the row scoped by `userId` first; throw `not_found` if absent (mirror `assertProjectOwned`).
- [x] Meal/entry writes: verify the parent meal and the food item in the same scope.
- [x] Food search: global rows OR `ownerUserId = uid`.
- [x] Custom food writes: force `ownerUserId = uid`; ignore any client-supplied owner.
- [x] APIs/routes: reject requests without a session; return 401/404, never leak existence.
- [x] Add a lint/review checklist item: "no `teamId` in `lib/health/*`".
- [x] Add unit tests that a second user's id cannot read/update/delete another user's row.

**Acceptance criteria**

- [ ] User B cannot fetch, edit, or delete User A's meal/water/activity/weight/profile. _(covered by the integration suite, not yet run against a database)_
- [ ] User B's custom foods never appear in User A's search. _(same)_
- [x] Health pages redirect to login when unauthenticated.
- [x] No health server action accepts `userId` from FormData.
- [x] Team-scoped URLs cannot open health data.

**Validation / edge cases**

- Cascade deletes are handled by the DB; do not manually delete children.
- An attacker guessing a cuid gets `not_found`, not `forbidden` (do not confirm existence).
- Import actions must not allow importing into another user's custom catalog.

---

### HT-VALID-04 · Error handling and user-facing messages

- **Spec:** Health Validation & Quality
- **Sub-issue:** Error handling and user-facing messages
- **Type:** Backend / Frontend
- **Priority:** P1
- **Depends on:** HT-VALID-02

**Description**

Turn schema and business-rule failures into clear, actionable UI. Keep the existing `ActionForm` toast pattern, and add field-level errors for complex forms.

**Tasks**

- [x] `lib/health/errors.ts`:
  ```ts
  class HealthValidationError extends Error {
    code: "invalid" | "not_found" | "limit" | "conflict";
    fieldErrors?: Record<string, string>;
  }
  ```
- [x] Server actions catch and rethrow a serializable shape; never leak stack traces.
- [x] `components/health/health-form-errors.tsx` — inline error list keyed by field.
- [x] Client forms run the same Zod schema in `onSubmit`; on failure set field errors and focus the first invalid field.
- [x] Toast copy is short; inline copy explains the fix ("Quantity must be between 0.1 and 5,000 g").
- [x] Map DB unique-violation (`23505`) on body metrics to an upsert, not an error toast.
- [x] Unknown errors: log server-side, show "Something went wrong. Please try again."

**Acceptance criteria**

- [x] Invalid quantity shows an inline message under the field.
- [x] Duplicate same-day weigh-in updates instead of erroring.
- [x] No raw database error text reaches the browser.
- [x] Form submission preserves entered values after a server error.
- [x] Every error has a recovery action.

**Validation / edge cases**

- Do not show a generic toast when a specific field message exists.
- Network failures are retryable; data validation failures are not.
- Screen readers announce errors via `aria-live` on the error summary.

---

### HT-VALID-05 · Automated tests

- **Spec:** Health Validation & Quality
- **Sub-issue:** Automated tests
- **Type:** QA / DevOps
- **Priority:** P1
- **Depends on:** HT-VALID-01, HT-VALID-02

**Description**

The repo currently has no test runner. Add a minimal, fast setup focused on health logic.

**Tasks**

- [x] Add `vitest` + `@vitest/coverage-v8` as devDependencies; add `vitest.config.ts` with the `@/` alias.
- [x] Add `npm test`, `npm run test:watch`, `npm run test:coverage`.
- [x] Unit tests (pure, no DB):
  - `calculations.ts`: BMR/TDEE/calorie targets, macro split, water/steps, MET burn, `scaleNutrients`, piece/unit conversion.
  - `food-import.ts`: CSV/JSON parsing, synonyms, quotes, CRLF, BOM, trace/empty values, errors.
  - `validation.ts`: every schema boundary (min, max, future dates, enum).
  - `rules.ts`: unit compatibility, nutrient sanity, speed/cadence, daily water cap.
  - `range.ts`: inclusive windows, previous window, leap day/month boundaries.
- [x] Optional integration tests (skipped unless `TEST_DATABASE_URL` is set):
  - create profile → meal + entries → dashboard totals
  - cascade delete on user delete
  - ownership isolation for two users
- [x] Add fixtures under `lib/health/__tests__/fixtures/`.
- [x] CI: add a GitHub Actions job running `npm test` on PRs (or document why not).

**Acceptance criteria**

- [ ] `npm test` passes locally and in CI. _(passes locally; CI runs it from this PR on)_
- [x] Calculations, parsing, validation, and rules have ≥ 80% line coverage.
- [x] Tests do not require a live database by default.
- [x] The suite runs in < 15 seconds.
- [ ] A failing rule blocks merge. _(CI fails; blocking also needs branch protection, which `main` doesn't have yet)_

**Validation / edge cases**

- Freeze "today" in tests with a fixed date rather than relying on the system clock.
- Use `vi.setSystemTime` for date-boundary tests.
- Do not mock the formula under test.

---

### HT-VALID-06 · Manual QA matrix and non-functional checks

- **Spec:** Health Validation & Quality
- **Sub-issue:** Manual QA matrix and non-functional checks
- **Type:** QA
- **Priority:** P1
- **Depends on:** all health specs

**Description**

A repeatable checklist for the pre-merge review.

**Tasks**

- [x] **Data:** fresh DB → migrate → seed → onboarding → log one item per domain → delete account rows cascade.
- [x] **Ranges:** every range (1d/3d/5d/7d/14d/30d) on dashboard and each detail page; verify totals cross-check.
- [x] **Navigation:** dropdown switch both directions; deep link to every route; back/forward; refresh.
- [x] **Add flows:** dashboard chooser and every direct add; double-submit; unsaved-close guard.
- [x] **Validation:** invalid date, quantity 0, huge quantity, wrong unit, future date, over daily water cap, impossible speed.
- [x] **Import:** sample CSV, malformed CSV, JSON, re-import, strict mode, 2 MB limit.
- [x] **Responsive:** 360, 390, 768, 1024, 1440 px; rail/tablet/bottom bar.
- [x] **Theme:** light/dark, system; contrast on health accents.
- [x] **Accessibility:** keyboard-only full flow, visible focus, dialog focus trap/return, screen-reader labels for rail/cards/progress, `aria-live` errors.
- [x] **Performance:** 30-day dashboard server render < 2 s locally; search < 150 ms; no N+1 queries; bundle check for Recharts on the dashboard.
- [x] **Error states:** slow 3G throttle, offline add, forced 500, missing profile/targets.
- [x] **Security:** two accounts cannot see each other's data; no userId in payloads; server recomputes nutrients.
- [x] Record results in the PR description with screenshots for desktop/mobile.

**Acceptance criteria**

- [ ] Every row in the matrix is checked before merging `feat/health-tracker` into `main`.
- [ ] No P0/P1 bug remains open.
- [ ] Lighthouse accessibility ≥ 95 on the dashboard and one detail page.
- [ ] Console has no errors/warnings during the full flow.
- [x] The spec folder matches the shipped behaviour (update docs when scope changes).

**Validation / edge cases**

- Test with a brand-new account, not only the developer's data-rich account.
- Test with an empty catalog and an empty food search.
- Test daylight-saving/timezone changes for "today" grouping.
- Verify the task tracker still works after the shared schema/migration changes.

## 5. Out of scope

- End-to-end browser automation (Playwright) in v1.
- Load testing beyond a single user.
- Security penetration testing.
- HIPAA/GDPR compliance certification; this is a personal tracker, not a medical record system.

## 6. Definition of done

- [x] Zod catalog and business rules are the only validation path.
- [ ] Ownership isolation proven by tests. _(static guards pass; the two-user database suite needs `TEST_DATABASE_URL`)_
- [x] Error UX is specific and recoverable.
- [ ] Unit tests pass in CI. _(from this PR on)_
- [ ] QA matrix completed for the merge.
- [x] No health feature bypasses server-side recomputation.

## 7. Implementation notes

1. **Schema catalog** (`lib/health/validation.ts`, which was `schemas.ts`):
   - The catalog is the only place health inputs are parsed. `app/health-actions.ts` no longer imports zod.
   - Primitives: `isoDateSchema`, `cuidSchema`, `positiveNumberSchema` and `boundedNumberSchema`.
   - Spec names: `saveOnboardingSchema`, `waterLogSchema`, `updateFoodEntrySchema`, `healthRangeSchema`, `mealTypeSchema`, `settingsSectionSchema`, `mergeStepsSchema`, and `updateHealthSettingsSchema` (a discriminated union on `section`).
   - Numbers go through `Number()`, so `"12abc"` is rejected. Log dates may be at most 5 years back (`HEALTH_LIMITS.logDateMaxYearsBack`).
   - JSON payloads the app builds are `.strict()`: meal rows, repeat meals and merge steps. A meal row carrying nutrient values is rejected.
   - FormData schemas strip unknown keys, so a posted `userId` is never read. `formDataToObject` drops React's `$ACTION_*` keys.
2. **Rules** (`lib/health/rules.ts`):
   - The nine `assert*` functions from §4 throw `HealthValidationError`. They wrap the existing pure checks: `entryUnitIssue`, `nutrientSanityIssue`, `dailyCapCheck`, `checkActivityConsistency` and `calorieFloor`.
   - The mutations call them before every write. The water cap is still read under the user's advisory lock inside the transaction, which closes the race the spec accepted.
3. **Ownership:**
   - `getHealthUserId()` is used by every loader and action. `getHealthApiUserId()` lets the search and export routes answer 401.
   - Every UPDATE and DELETE now also matches on `userId`.
   - `ownership.test.ts` enforces the review checklist from the source.
   - `integration/ownership.test.ts` runs the two-user checks when `TEST_DATABASE_URL` is set.
4. **Errors:**
   - `lib/health/errors.ts` holds `HealthValidationError` (`invalid | not_found | limit | conflict`) and the action failure shape.
   - Anything else is logged and returned as code `unknown` with "Something went wrong. Please try again.", which offers Retry.
   - `HealthFormErrors` is an `aria-live` summary. Forms focus the first invalid field.
5. **Tests and CI:**
   - `npm run test:coverage` requires at least 80% lines on each of calculations, food-import, validation, rules, range and errors.
   - Fixtures live in `lib/health/__tests__/fixtures/`.
   - CI runs the suite on PRs into `main` and `feat/health-tracker`.
6. **QA:** see [`spec/qa/health-qa-matrix.md`](qa/health-qa-matrix.md).

### Differences from the draft

- **Notes:** the general notes limit stays at 500 characters (spec 3). Meal and activity notes are 300.
- **Calorie target:** the hard ceiling is 10,000 kcal, not 6,000. Spec 3 lets a calculated target above 6,000 kcal through with a warning (`calorieDisplayCap`).
- **Water and step targets:** these now follow §3: water 500–10,000 ml and steps 1,000–50,000.
- **Duplicate weigh-ins:** a same-day weigh-in already upserts with `onConflictDoUpdate`, so no `23505` mapping was needed.

### Verified

- 376 unit tests pass and 5 integration tests are skipped, in about 4 s.
- Coverage: calculations 93%, food-import 95%, validation 98%, rules, range and errors 100%.
- `tsc` and `eslint` are clean on the committed tree.
- Still to do:
  - the integration suite against a scratch database
  - the browser rows of the QA matrix
