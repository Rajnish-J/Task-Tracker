# Health Tracker · QA matrix

The pre-merge checklist for the health module: spec 10, HT-VALID-06 (#76).

- **When to run it:** before `feat/health-tracker` is merged into `main`.
- **How to run it:** work through every row and record the result, date and notes. Attach the desktop and mobile screenshots to the PR.
- **Which account:** use a brand-new account for the data, add-flow and validation rows, not only a data-rich developer account.

**Result key:**

- ✅ pass
- ❌ fail, with a link to the issue
- ⏭ not applicable
- ⬜ not run yet

The rows marked *(automated)* run in CI on every PR, through `npm run test:coverage`.

## 0. Automated gates

| # | Check | How | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| A1 | Unit tests pass | `npm test` | ✅ | 2026-12-13 | 376 passed and 5 skipped (the integration suite) in about 4 s |
| A2 | Coverage ≥ 80% lines on each covered file | `npm run test:coverage` | ✅ | 2026-12-13 | calculations 93%, food-import 95%, validation 98%, rules 100%, range 100%, errors 100% |
| A3 | Typecheck and lint | `npx tsc --noEmit`, `npm run lint` | ✅ | 2026-12-13 | Clean on the spec 10 commits |
| A4 | Production build | `npm run build` (CI) | ⬜ | | See the PR's CI run |
| A5 | No `teamId` in the health module | `ownership.test.ts` *(automated)* | ✅ | 2026-12-13 | |
| A6 | No server action reads a `userId` from the request; every write core takes the session's `userId` | `ownership.test.ts` *(automated)* | ✅ | 2026-12-13 | |
| A7 | Every UPDATE and DELETE in the write core is scoped by user | `ownership.test.ts` *(automated)* | ✅ | 2026-12-13 | |
| A8 | Two-user isolation and the cascade on user delete | `TEST_DATABASE_URL=… npm test` | ⬜ | | Needs a scratch Neon branch with `npm run db:health` applied. Never run it against production. |
| A9 | The server recomputes nutrients; the client can't send them | `validation.test.ts` *(automated)* | ✅ | 2026-12-13 | Meal rows are `.strict()`: a row with nutrient values is rejected |

## 1. Data

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| D1 | Fresh DB → `npm run db:health` → `npm run db:seed:health` → `npm run db:health:verify` passes | ⬜ | | |
| D2 | A new account is sent to onboarding and can complete it | ⬜ | | |
| D3 | Log one item in each domain: meal, water, steps, workout and weigh-in | ⬜ | | |
| D4 | Deleting the account's user row removes every health row (cascade) | ⬜ | | Also covered by A8 |
| D5 | The task tracker still works after the health migrations: boards, tasks, teams and chat | ⬜ | | |

## 2. Ranges

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| R1 | 1d, 3d, 5d, 7d, 14d and 30d on the dashboard | ⬜ | | |
| R2 | The same ranges on every detail page: calories, macros, micros, water, steps, workouts and weight | ⬜ | | |
| R3 | Dashboard totals match the detail pages for the same range | ⬜ | | |
| R4 | An invalid `?range=` falls back to the default and fixes the URL | ⬜ | | |

## 3. Navigation

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| N1 | Switch modules both ways from the account menu | ⬜ | | |
| N2 | A deep link opens every health route directly | ⬜ | | |
| N3 | Back and forward keep the range and the scroll position | ⬜ | | |
| N4 | A refresh on any health route keeps the same view | ⬜ | | |
| N5 | Signed out, a health URL goes to /login and returns to the page after sign-in | ⬜ | | |

## 4. Add flows

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| F1 | Dashboard chooser → each form → Back → chooser | ⬜ | | |
| F2 | Direct add on every metric page, with the right preset | ⬜ | | |
| F3 | A double-clicked Save creates one row: meal, water and activity | ⬜ | | |
| F4 | Closing with unsaved input asks first (meal composer) | ⬜ | | |
| F5 | `?add=` and `?entry=` links open the right dialog and clean up the URL | ⬜ | | |

## 5. Validation

| # | Check | Expected | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| V1 | Invalid date (typed) | "Choose a valid date." under the date | ⬜ | | |
| V2 | Future date | "The date can't be in the future." | ⬜ | | |
| V3 | Date more than 5 years back | "The date can't be more than 5 years ago." | ⬜ | | |
| V4 | Quantity 0 | Inline message under the quantity, no toast | ⬜ | | |
| V5 | Huge quantity (6,000 g) | "…at most 5,000 g", named after the food | ⬜ | | |
| V6 | Wrong unit (ml for a g food) | Unit message under the row | ⬜ | | |
| V7 | Over the daily water cap (more than 15,000 ml) | "That would exceed the daily safe limit" on the amount | ⬜ | | |
| V8 | Impossible speed (41 km in 1 h running) | Message on the distance | ⬜ | | |
| V9 | Calorie target below the floor (1,199 F / 1,499 M) | Message on the calorie target | ⬜ | | |
| V10 | Focus moves to the first invalid field after a failed save | | ⬜ | | |
| V11 | Values stay in the form after a server error | | ⬜ | | |

## 6. Import

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| I1 | The sample CSV (`lib/health/__tests__/fixtures/foods-sample.csv`): preview, then import | ⬜ | | 3 rows import and 2 errors are listed |
| I2 | A malformed CSV (unterminated quote) shows a file error and imports nothing | ⬜ | | |
| I3 | The JSON sample gives the same result as the CSV | ⬜ | | |
| I4 | Re-importing the same file updates rows and adds no duplicates | ⬜ | | |
| I5 | Strict mode rejects a file that has any errors | ⬜ | | |
| I6 | A file over 2 MB is refused in the app with the script hint | ⬜ | | |
| I7 | An empty catalog and an empty search show their empty states | ⬜ | | |

## 7. Responsive

| # | Width | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| S1 | 360 px: bottom bar, dialogs full height | ⬜ | | |
| S2 | 390 px | ⬜ | | |
| S3 | 768 px: tablet rail | ⬜ | | |
| S4 | 1024 px | ⬜ | | |
| S5 | 1440 px: floating rail | ⬜ | | |

## 8. Theme

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| T1 | Light, dark and system | ⬜ | | |
| T2 | Contrast of the health accents (emerald, amber, rose) in both themes | ⬜ | | |

## 9. Accessibility

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| X1 | A full flow with the keyboard only: onboarding, log a meal, edit, delete, undo | ⬜ | | |
| X2 | Focus is visible everywhere | ⬜ | | |
| X3 | Dialogs trap focus and return it to the opener | ⬜ | | |
| X4 | Screen-reader labels on the rail, cards and progress rings | ⬜ | | |
| X5 | Errors are announced (the `aria-live` error summary) | ⬜ | | |
| X6 | Lighthouse accessibility ≥ 95 on the dashboard and one detail page | ⬜ | | |

## 10. Performance

| # | Check | Target | Result | Date | Notes |
| --- | --- | --- | --- | --- | --- |
| P1 | 30-day dashboard, server render | < 2 s locally | ⬜ | | |
| P2 | Food search response | < 150 ms | ⬜ | | |
| P3 | No N+1 queries: the dashboard runs 6 queries for any range | | ⬜ | | |
| P4 | Recharts is loaded only where charts render | | ⬜ | | |

## 11. Error states

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| E1 | Slow 3G: pending states, and no double submit | ⬜ | | |
| E2 | Offline add: "Couldn't … Check your connection" with Retry | ⬜ | | |
| E3 | A forced 500 in an action: "Something went wrong. Please try again." with Retry, and no raw error text | ⬜ | | |
| E4 | Missing profile or targets: onboarding redirect, "Set a target" | ⬜ | | |
| E5 | Daylight-saving or timezone change: "today" groups by the user's timezone | ⬜ | | Covered by `fixtures.test.ts`; check it once in the UI |

## 12. Security

| # | Check | Result | Date | Notes |
| --- | --- | --- | --- | --- |
| SEC1 | Two accounts can't see each other's data, by URL or by `?entry=` id | ⬜ | | Also covered by A8 |
| SEC2 | No `userId` in any request payload (check the network tab) | ⬜ | | |
| SEC3 | `GET /api/health/foods/search` and the export return 401 when signed out | ⬜ | | |
| SEC4 | A guessed id gets "no longer exists", never "forbidden" | ⬜ | | |

## Sign-off

- [ ] Every row above is ✅ or ⏭.
- [ ] No P0 or P1 bug is open.
- [ ] The console has no errors or warnings during the full flow.
- [ ] The spec folder matches what shipped.
