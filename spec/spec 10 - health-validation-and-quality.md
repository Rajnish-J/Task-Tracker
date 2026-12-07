---
spec: "Health Validation & Quality"
slug: health-validation-and-quality
module: health
status: draft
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

- [ ] `lib/health/validation.ts`:
  - primitives: `isoDateSchema`, `cuidSchema`, `positiveNumberSchema`, `boundedNumberSchema`
  - `healthProfileSchema` (onboarding + settings variants)
  - `bodyMetricSchema`
  - `foodItemSchema` (custom food + import row)
  - `mealLogSchema`, `foodEntrySchema`, `updateFoodEntrySchema`
  - `waterLogSchema`
  - `activityLogSchema`
  - `healthRangeSchema` (`1d|3d|5d|7d|14d|30d`)
  - `saveOnboardingSchema`, `updateHealthSettingsSchema`
- [ ] Use `z.enum` on the constants arrays, not duplicated literal unions.
- [ ] Add `.strict()` where unknown keys must be rejected.
- [ ] Trim strings and coerce numeric form strings explicitly (`z.coerce.number()` for FormData) while keeping range checks.
- [ ] Export `type X = z.infer<typeof xSchema>` and use those types in mutations/UI.
- [ ] Add helpful error messages for every refinement.

**Acceptance criteria**

- [ ] All server actions parse through this catalog.
- [ ] Client forms import the same schemas for pre-submit validation.
- [ ] No `z.object` definitions exist outside this file (except trivial component-local UI state).
- [ ] Enum changes update types automatically.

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

- [ ] `lib/health/rules.ts`:
  - `assertNotFutureDate(date)`
  - `assertFoodVisible(food, userId)`
  - `assertUnitCompatible(food, unit)`
  - `assertEntryQuantity(quantity, unit, food)`
  - `assertNutrientSanity(scaled)`
  - `assertWaterDailyCap(userId, date, newAmount)`
  - `assertActivityConsistency(input)`
  - `assertSafeCalorieTarget(profile, target)`
  - `assertProfileComplete(profile)`
- [ ] Each throws `HealthValidationError` with `{ field, message, code }`.
- [ ] Cross-field Zod `superRefine` for schema-local rules; `rules.ts` for context-dependent ones.
- [ ] Keep thresholds in `lib/health/constants.ts` (`LIMITS`) so tests and UI copy agree.
- [ ] Add a short comment per rule explaining *why* the limit exists.

**Acceptance criteria**

- [ ] Business rules run before any insert/update.
- [ ] Context-dependent rules are covered by unit tests.
- [ ] No rule is enforced only in the client.
- [ ] Error messages are user-facing and specific.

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

- [ ] Add `getHealthUserId()` helper wrapping `getCurrentUserId()`; use it in every health data/mutation function.
- [ ] Every read: `where(and(eq(table.userId, uid), …))`.
- [ ] Every update/delete: load the row scoped by `userId` first; throw `not_found` if absent (mirror `assertProjectOwned`).
- [ ] Meal/entry writes: verify the parent meal and the food item in the same scope.
- [ ] Food search: global rows OR `ownerUserId = uid`.
- [ ] Custom food writes: force `ownerUserId = uid`; ignore any client-supplied owner.
- [ ] APIs/routes: reject requests without a session; return 401/404, never leak existence.
- [ ] Add a lint/review checklist item: "no `teamId` in `lib/health/*`".
- [ ] Add unit tests that a second user's id cannot read/update/delete another user's row.

**Acceptance criteria**

- [ ] User B cannot fetch, edit, or delete User A's meal/water/activity/weight/profile.
- [ ] User B's custom foods never appear in User A's search.
- [ ] Health pages redirect to login when unauthenticated.
- [ ] No health server action accepts `userId` from FormData.
- [ ] Team-scoped URLs cannot open health data.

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

- [ ] `lib/health/errors.ts`:
  ```ts
  class HealthValidationError extends Error {
    code: "invalid" | "not_found" | "limit" | "conflict";
    fieldErrors?: Record<string, string>;
  }
  ```
- [ ] Server actions catch and rethrow a serializable shape; never leak stack traces.
- [ ] `components/health/health-form-errors.tsx` — inline error list keyed by field.
- [ ] Client forms run the same Zod schema in `onSubmit`; on failure set field errors and focus the first invalid field.
- [ ] Toast copy is short; inline copy explains the fix ("Quantity must be between 0.1 and 5,000 g").
- [ ] Map DB unique-violation (`23505`) on body metrics to an upsert, not an error toast.
- [ ] Unknown errors: log server-side, show "Something went wrong. Please try again."

**Acceptance criteria**

- [ ] Invalid quantity shows an inline message under the field.
- [ ] Duplicate same-day weigh-in updates instead of erroring.
- [ ] No raw database error text reaches the browser.
- [ ] Form submission preserves entered values after a server error.
- [ ] Every error has a recovery action.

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

- [ ] Add `vitest` + `@vitest/coverage-v8` as devDependencies; add `vitest.config.ts` with the `@/` alias.
- [ ] Add `npm test`, `npm run test:watch`, `npm run test:coverage`.
- [ ] Unit tests (pure, no DB):
  - `calculations.ts`: BMR/TDEE/calorie targets, macro split, water/steps, MET burn, `scaleNutrients`, piece/unit conversion.
  - `food-import.ts`: CSV/JSON parsing, synonyms, quotes, CRLF, BOM, trace/empty values, errors.
  - `validation.ts`: every schema boundary (min, max, future dates, enum).
  - `rules.ts`: unit compatibility, nutrient sanity, speed/cadence, daily water cap.
  - `range.ts`: inclusive windows, previous window, leap day/month boundaries.
- [ ] Optional integration tests (skipped unless `TEST_DATABASE_URL` is set):
  - create profile → meal + entries → dashboard totals
  - cascade delete on user delete
  - ownership isolation for two users
- [ ] Add fixtures under `lib/health/__tests__/fixtures/`.
- [ ] CI: add a GitHub Actions job running `npm test` on PRs (or document why not).

**Acceptance criteria**

- [ ] `npm test` passes locally and in CI.
- [ ] Calculations, parsing, validation, and rules have ≥ 80% line coverage.
- [ ] Tests do not require a live database by default.
- [ ] The suite runs in < 15 seconds.
- [ ] A failing rule blocks merge.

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

- [ ] **Data:** fresh DB → migrate → seed → onboarding → log one item per domain → delete account rows cascade.
- [ ] **Ranges:** every range (1d/3d/5d/7d/14d/30d) on dashboard and each detail page; verify totals cross-check.
- [ ] **Navigation:** dropdown switch both directions; deep link to every route; back/forward; refresh.
- [ ] **Add flows:** dashboard chooser and every direct add; double-submit; unsaved-close guard.
- [ ] **Validation:** invalid date, quantity 0, huge quantity, wrong unit, future date, over daily water cap, impossible speed.
- [ ] **Import:** sample CSV, malformed CSV, JSON, re-import, strict mode, 2 MB limit.
- [ ] **Responsive:** 360, 390, 768, 1024, 1440 px; rail/tablet/bottom bar.
- [ ] **Theme:** light/dark, system; contrast on health accents.
- [ ] **Accessibility:** keyboard-only full flow, visible focus, dialog focus trap/return, screen-reader labels for rail/cards/progress, `aria-live` errors.
- [ ] **Performance:** 30-day dashboard server render < 2 s locally; search < 150 ms; no N+1 queries; bundle check for Recharts on the dashboard.
- [ ] **Error states:** slow 3G throttle, offline add, forced 500, missing profile/targets.
- [ ] **Security:** two accounts cannot see each other's data; no userId in payloads; server recomputes nutrients.
- [ ] Record results in the PR description with screenshots for desktop/mobile.

**Acceptance criteria**

- [ ] Every row in the matrix is checked before merging `feat/health-tracker` into `main`.
- [ ] No P0/P1 bug remains open.
- [ ] Lighthouse accessibility ≥ 95 on the dashboard and one detail page.
- [ ] Console has no errors/warnings during the full flow.
- [ ] The spec folder matches the shipped behaviour (update docs when scope changes).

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

- [ ] Zod catalog and business rules are the only validation path.
- [ ] Ownership isolation proven by tests.
- [ ] Error UX is specific and recoverable.
- [ ] Unit tests pass in CI.
- [ ] QA matrix completed for the merge.
- [ ] No health feature bypasses server-side recomputation.
