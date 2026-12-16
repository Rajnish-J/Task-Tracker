# Issues index

Every spec issue and its sub-issues on GitHub, grouped by module.
Each spec's sub-issues are linked on GitHub, so the spec issue shows their progress.

- **Repository issues:** https://github.com/Rajnish-J/Task-Tracker/issues
- **Last updated:** 2026-12-16. ✅ means closed.

## Summary

| Module | Spec issues | Sub-issues closed | State |
| --- | --- | --- | --- |
| Task Tracker | – | – | Shipped on `main` (PRs #1–#4); no spec issues yet |
| Health Tracker | 10 of 10 closed | 61 of 61 | Merged to `main` in [#191](https://github.com/Rajnish-J/Task-Tracker/pull/191) |
| Health Tracker fixes | 1 of 1 closed | 6 of 6 | Merged to `main` in [#225](https://github.com/Rajnish-J/Task-Tracker/pull/225); Google Fit ruled out of scope |
| Finance Tracker | 13 of 13 closed | 76 of 76 | Merged to `main` in [#205](https://github.com/Rajnish-J/Task-Tracker/pull/205); all decisions closed |

No issues are open on GitHub. Closing them did not finish the items below.

## Outstanding after close

- [ ] Signed-in browser QA for [health](spec/qa/health-qa-matrix.md), [finance](spec/qa/finance-qa-matrix.md) and the health fixes: not run.
- [ ] Health QA gates A4 (production build, see CI) and A8 (two-user database test) are not recorded.
- [ ] "Show paise" on Finance Settings is not built.
- [ ] Real-data import of the two workbooks, compared with the Money Manager balances.
- [ ] The smaller gaps listed as unchecked under each spec below.
- [ ] Health time picker: apply migration `0013` (`npm run db:health`) to each database before deploying, then browser QA. See [the section below](#health-time-picker).

## Task Tracker

No spec issues on GitHub yet. The module was built before the spec process and shipped to `main` in these PRs:

| PR | What it shipped |
| --- | --- |
| [#1](https://github.com/Rajnish-J/Task-Tracker/pull/1) | Scaffold |
| [#2](https://github.com/Rajnish-J/Task-Tracker/pull/2) | Timelines, task and dashboard changes |
| [#3](https://github.com/Rajnish-J/Task-Tracker/pull/3) | Phase two |
| [#4](https://github.com/Rajnish-J/Task-Tracker/pull/4) | Chat assistant on Groq, with saved conversations |

The mobile-experience map, **Wayfinder · Task Tracker mobile experience**, has been drafted with 10 decision tickets, but it has not been created on GitHub yet. Add its links here once it is.

## Health Tracker

Label: `health-tracker`. The spec documents are in [`spec/`](spec/), and the manual QA matrix is [`spec/qa/health-qa-matrix.md`](spec/qa/health-qa-matrix.md).

All ten specs were merged into `feat/health-tracker` one PR at a time, then into `main` in [#191](https://github.com/Rajnish-J/Task-Tracker/pull/191).

### [Spec 1 · Health Database & Data Model](https://github.com/Rajnish-J/Task-Tracker/issues/6) · #6 · ✅ Closed

Spec document: [`spec/spec 1 - health-database-and-data-model.md`](spec/spec%201%20-%20health-database-and-data-model.md) · Delivered in [#5](https://github.com/Rajnish-J/Task-Tracker/pull/5)

| # | Sub-issue | Status |
| - | --- | --- |
| [#16](https://github.com/Rajnish-J/Task-Tracker/issues/16) | HT-DB-01 · Health enums and shared constants | ✅ Closed |
| [#17](https://github.com/Rajnish-J/Task-Tracker/issues/17) | HT-DB-02 · HealthProfile table | ✅ Closed |
| [#18](https://github.com/Rajnish-J/Task-Tracker/issues/18) | HT-DB-03 · Food catalog and import batches | ✅ Closed |
| [#19](https://github.com/Rajnish-J/Task-Tracker/issues/19) | HT-DB-04 · Meal logs and food entries with nutrient snapshots | ✅ Closed |
| [#20](https://github.com/Rajnish-J/Task-Tracker/issues/20) | HT-DB-05 · Water, activity, and body metric tables | ✅ Closed |
| [#21](https://github.com/Rajnish-J/Task-Tracker/issues/21) | HT-DB-06 · Constraints, indexes, and relation wiring | ✅ Closed |
| [#22](https://github.com/Rajnish-J/Task-Tracker/issues/22) | HT-DB-07 · Migration, apply script, and seed verification | ✅ Closed |

### [Spec 2 · Health Navigation & Shell](https://github.com/Rajnish-J/Task-Tracker/issues/7) · #7 · ✅ Closed

Spec document: [`spec/spec 2 - health-navigation-and-shell.md`](spec/spec%202%20-%20health-navigation-and-shell.md) · Delivered in [#77](https://github.com/Rajnish-J/Task-Tracker/pull/77)

| # | Sub-issue | Status |
| - | --- | --- |
| [#23](https://github.com/Rajnish-J/Task-Tracker/issues/23) | HT-NAV-01 · Add Health Tracker to the profile dropdown | ✅ Closed |
| [#24](https://github.com/Rajnish-J/Task-Tracker/issues/24) | HT-NAV-02 · Health route group, auth guard, and metadata | ✅ Closed |
| [#25](https://github.com/Rajnish-J/Task-Tracker/issues/25) | HT-NAV-03 · HealthShell and floating icon rail | ✅ Closed |
| [#26](https://github.com/Rajnish-J/Task-Tracker/issues/26) | HT-NAV-04 · Responsive behaviour and mobile navigation | ✅ Closed |
| [#27](https://github.com/Rajnish-J/Task-Tracker/issues/27) | HT-NAV-05 · Health header, breadcrumb, and metric sub-navigation | ✅ Closed |
| [#28](https://github.com/Rajnish-J/Task-Tracker/issues/28) | HT-NAV-06 · Cross-module parity: profile, theme, notifications, and version | ✅ Closed |

### [Spec 3 · Health Body Metrics & Goals](https://github.com/Rajnish-J/Task-Tracker/issues/8) · #8 · ✅ Closed

Spec document: [`spec/spec 3 - health-body-metrics-and-goals.md`](spec/spec%203%20-%20health-body-metrics-and-goals.md) · Delivered in [#78](https://github.com/Rajnish-J/Task-Tracker/pull/78)

| # | Sub-issue | Status |
| - | --- | --- |
| [#29](https://github.com/Rajnish-J/Task-Tracker/issues/29) | HT-METRIC-01 · Onboarding wizard | ✅ Closed |
| [#30](https://github.com/Rajnish-J/Task-Tracker/issues/30) | HT-METRIC-02 · Target calculation and persistence | ✅ Closed |
| [#31](https://github.com/Rajnish-J/Task-Tracker/issues/31) | HT-METRIC-03 · Weight and body measurement logging | ✅ Closed |
| [#32](https://github.com/Rajnish-J/Task-Tracker/issues/32) | HT-METRIC-04 · Weight detail page | ✅ Closed |
| [#33](https://github.com/Rajnish-J/Task-Tracker/issues/33) | HT-METRIC-05 · Health settings page | ✅ Closed |
| [#34](https://github.com/Rajnish-J/Task-Tracker/issues/34) | HT-METRIC-06 · Goal progress and insights on the dashboard | ✅ Closed |

### [Spec 4 · Health Food Catalog & Search](https://github.com/Rajnish-J/Task-Tracker/issues/9) · #9 · ✅ Closed

Spec document: [`spec/spec 4 - health-food-catalog.md`](spec/spec%204%20-%20health-food-catalog.md) · Delivered in [#79](https://github.com/Rajnish-J/Task-Tracker/pull/79)

| # | Sub-issue | Status |
| - | --- | --- |
| [#35](https://github.com/Rajnish-J/Task-Tracker/issues/35) | HT-FOOD-01 · Import parser and normalization library | ✅ Closed |
| [#36](https://github.com/Rajnish-J/Task-Tracker/issues/36) | HT-FOOD-02 · Import persistence: dedupe, upsert, provenance | ✅ Closed |
| [#37](https://github.com/Rajnish-J/Task-Tracker/issues/37) | HT-FOOD-03 · Repo import script and npm command | ✅ Closed |
| [#38](https://github.com/Rajnish-J/Task-Tracker/issues/38) | HT-FOOD-04 · In-app import screen | ✅ Closed |
| [#39](https://github.com/Rajnish-J/Task-Tracker/issues/39) | HT-FOOD-05 · Food search API | ✅ Closed |
| [#40](https://github.com/Rajnish-J/Task-Tracker/issues/40) | HT-FOOD-06 · Food search combobox and quantity calculator | ✅ Closed |

### [Spec 5 · Health Nutrition Tracking](https://github.com/Rajnish-J/Task-Tracker/issues/10) · #10 · ✅ Closed

Spec document: [`spec/spec 5 - health-nutrition-tracking.md`](spec/spec%205%20-%20health-nutrition-tracking.md) · Delivered in [#80](https://github.com/Rajnish-J/Task-Tracker/pull/80)

| # | Sub-issue | Status |
| - | --- | --- |
| [#41](https://github.com/Rajnish-J/Task-Tracker/issues/41) | HT-NUTRI-01 · Meal composer dialog | ✅ Closed |
| [#42](https://github.com/Rajnish-J/Task-Tracker/issues/42) | HT-NUTRI-02 · Server-side nutrient computation and transactional insert | ✅ Closed |
| [#43](https://github.com/Rajnish-J/Task-Tracker/issues/43) | HT-NUTRI-03 · Calories detail page | ✅ Closed |
| [#44](https://github.com/Rajnish-J/Task-Tracker/issues/44) | HT-NUTRI-04 · Macro detail pages (carbs, sugar, protein, fat, fiber) | ✅ Closed |
| [#45](https://github.com/Rajnish-J/Task-Tracker/issues/45) | HT-NUTRI-05 · Micronutrients detail page | ✅ Closed |
| [#46](https://github.com/Rajnish-J/Task-Tracker/issues/46) | HT-NUTRI-06 · Edit and delete entries | ✅ Closed |
| [#47](https://github.com/Rajnish-J/Task-Tracker/issues/47) | HT-NUTRI-07 · Nutrition validation and duplicate handling | ✅ Closed |

### [Spec 6 · Health Hydration Tracking](https://github.com/Rajnish-J/Task-Tracker/issues/11) · #11 · ✅ Closed

Spec document: [`spec/spec 6 - health-hydration.md`](spec/spec%206%20-%20health-hydration.md) · Delivered in [#81](https://github.com/Rajnish-J/Task-Tracker/pull/81)

| # | Sub-issue | Status |
| - | --- | --- |
| [#48](https://github.com/Rajnish-J/Task-Tracker/issues/48) | HT-WATER-01 · Water server actions and presets | ✅ Closed |
| [#49](https://github.com/Rajnish-J/Task-Tracker/issues/49) | HT-WATER-02 · Dashboard card and goal ring | ✅ Closed |
| [#50](https://github.com/Rajnish-J/Task-Tracker/issues/50) | HT-WATER-03 · Water detail page | ✅ Closed |
| [#51](https://github.com/Rajnish-J/Task-Tracker/issues/51) | HT-WATER-04 · Hydration validation and undo | ✅ Closed |

### [Spec 7 · Health Activity & Fitness Tracking](https://github.com/Rajnish-J/Task-Tracker/issues/12) · #12 · ✅ Closed

Spec document: [`spec/spec 7 - health-activity.md`](spec/spec%207%20-%20health-activity.md) · Delivered in [#127](https://github.com/Rajnish-J/Task-Tracker/pull/127)

| # | Sub-issue | Status |
| - | --- | --- |
| [#52](https://github.com/Rajnish-J/Task-Tracker/issues/52) | HT-ACT-01 · Activity logging form | ✅ Closed |
| [#53](https://github.com/Rajnish-J/Task-Tracker/issues/53) | HT-ACT-02 · MET-based calorie burn calculation | ✅ Closed |
| [#54](https://github.com/Rajnish-J/Task-Tracker/issues/54) | HT-ACT-03 · Steps detail page | ✅ Closed |
| [#55](https://github.com/Rajnish-J/Task-Tracker/issues/55) | HT-ACT-04 · Workout detail page | ✅ Closed |
| [#56](https://github.com/Rajnish-J/Task-Tracker/issues/56) | HT-ACT-05 · Activity validation and consistency rules | ✅ Closed |
| [#57](https://github.com/Rajnish-J/Task-Tracker/issues/57) | HT-ACT-06 · Edit, delete, and daily merge behavior | ✅ Closed |

### [Spec 8 · Health Dashboard](https://github.com/Rajnish-J/Task-Tracker/issues/13) · #13 · ✅ Closed

Spec document: [`spec/spec 8 - health-dashboard.md`](spec/spec%208%20-%20health-dashboard.md) · Delivered in [#188](https://github.com/Rajnish-J/Task-Tracker/pull/188)

| # | Sub-issue | Status |
| - | --- | --- |
| [#58](https://github.com/Rajnish-J/Task-Tracker/issues/58) | HT-DASH-01 · Range filter with URL state and transition | ✅ Closed |
| [#59](https://github.com/Rajnish-J/Task-Tracker/issues/59) | HT-DASH-02 · Aggregation layer for all metrics | ✅ Closed |
| [#60](https://github.com/Rajnish-J/Task-Tracker/issues/60) | HT-DASH-03 · KPI cards and progress | ✅ Closed |
| [#61](https://github.com/Rajnish-J/Task-Tracker/issues/61) | HT-DASH-04 · Dashboard charts | ✅ Closed |
| [#62](https://github.com/Rajnish-J/Task-Tracker/issues/62) | HT-DASH-05 · Click-through navigation from cards | ✅ Closed |
| [#63](https://github.com/Rajnish-J/Task-Tracker/issues/63) | HT-DASH-06 · Loading, empty, error, and refresh states | ✅ Closed |
| [#64](https://github.com/Rajnish-J/Task-Tracker/issues/64) | HT-DASH-07 · Recent activity panel and dashboard add orchestration | ✅ Closed |

### [Spec 9 · Health Add-Data Flows](https://github.com/Rajnish-J/Task-Tracker/issues/14) · #14 · ✅ Closed

Spec document: [`spec/spec 9 - health-add-data-flows.md`](spec/spec%209%20-%20health-add-data-flows.md) · Delivered in [#189](https://github.com/Rajnish-J/Task-Tracker/pull/189)

| # | Sub-issue | Status |
| - | --- | --- |
| [#65](https://github.com/Rajnish-J/Task-Tracker/issues/65) | HT-ADD-01 · Shared AddButton and metric registry | ✅ Closed |
| [#66](https://github.com/Rajnish-J/Task-Tracker/issues/66) | HT-ADD-02 · Dashboard category chooser | ✅ Closed |
| [#67](https://github.com/Rajnish-J/Task-Tracker/issues/67) | HT-ADD-03 · Page-level direct add | ✅ Closed |
| [#68](https://github.com/Rajnish-J/Task-Tracker/issues/68) | HT-ADD-04 · Quick add, recent foods, and repeat | ✅ Closed |
| [#69](https://github.com/Rajnish-J/Task-Tracker/issues/69) | HT-ADD-05 · Mutation feedback: toast, refresh, and errors | ✅ Closed |
| [#70](https://github.com/Rajnish-J/Task-Tracker/issues/70) | HT-ADD-06 · Deep links and multi-step state | ✅ Closed |

### [Spec 10 · Health Validation & Quality](https://github.com/Rajnish-J/Task-Tracker/issues/15) · #15 · ✅ Closed

Spec document: [`spec/spec 10 - health-validation-and-quality.md`](spec/spec%2010%20-%20health-validation-and-quality.md) · Delivered in [#190](https://github.com/Rajnish-J/Task-Tracker/pull/190)

| # | Sub-issue | Status |
| - | --- | --- |
| [#71](https://github.com/Rajnish-J/Task-Tracker/issues/71) | HT-VALID-01 · Zod schema catalog | ✅ Closed |
| [#72](https://github.com/Rajnish-J/Task-Tracker/issues/72) | HT-VALID-02 · Business rules and cross-field validation | ✅ Closed |
| [#73](https://github.com/Rajnish-J/Task-Tracker/issues/73) | HT-VALID-03 · Ownership, authorization, and personal-only enforcement | ✅ Closed |
| [#74](https://github.com/Rajnish-J/Task-Tracker/issues/74) | HT-VALID-04 · Error handling and user-facing messages | ✅ Closed |
| [#75](https://github.com/Rajnish-J/Task-Tracker/issues/75) | HT-VALID-05 · Automated tests | ✅ Closed |
| [#76](https://github.com/Rajnish-J/Task-Tracker/issues/76) | HT-VALID-06 · Manual QA matrix and non-functional checks | ✅ Closed |

## Health Tracker fixes

Labels: `health-tracker` and `bug`, with `priority: P0` or `priority: P1`. The spec is [`spec/spec 11 - health-tracker-fixes.md`](spec/spec%2011%20-%20health-tracker-fixes.md).

Each fix is built on its own branch, taken from `fixes/health-tracker`, with a PR back into it. All six were merged, and `fixes/health-tracker` went to `main` in [#225](https://github.com/Rajnish-J/Task-Tracker/pull/225).

### [Health Tracker fixes: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/207) · #207 · ✅ Closed

| # | Ticket | Kind | Status |
| - | --- | --- | --- |
| [#208](https://github.com/Rajnish-J/Task-Tracker/issues/208) | Google Fit live activity data | research | ✅ Closed (out of scope) |
| [#209](https://github.com/Rajnish-J/Task-Tracker/issues/209) | Meal time storage | grilling | ✅ Closed |
| [#210](https://github.com/Rajnish-J/Task-Tracker/issues/210) | Specific-day navigation model | grilling | ✅ Closed |

- **Meal time storage:** a nullable `MealLog.loggedAt`, set from the dialog's date + time. Old rows fall back to `createdAt`.
- **Specific-day navigation:** a `?date=` anchor that every range ends on, with ‹ / ›, a date picker and a Today reset.
- **Out of scope:** Google Fit live data on the Activity page. Google closed Fit API sign-ups in May 2024 and ends the APIs at the end of 2026.

### [Spec 11 · Health Tracker Fixes](https://github.com/Rajnish-J/Task-Tracker/issues/211) · #211 · ✅ Closed

| # | Sub-issue | Priority | Branch | PR | Status |
| - | --- | --- | --- | --- | --- |
| [#212](https://github.com/Rajnish-J/Task-Tracker/issues/212) | HT-FIX-01 · Log water and meals at an earlier time | P0 | `fix/health-log-time` | [#217](https://github.com/Rajnish-J/Task-Tracker/pull/217) | ✅ Closed |
| [#213](https://github.com/Rajnish-J/Task-Tracker/issues/213) | HT-FIX-02 · Go to a specific day, and step back or forward a day | P0 | `fix/health-day-navigation` | [#218](https://github.com/Rajnish-J/Task-Tracker/pull/218) | ✅ Closed |
| [#214](https://github.com/Rajnish-J/Task-Tracker/issues/214) | HT-FIX-03 · Onboarding date of birth: pick year, month and day reliably | P0 | `fix/health-onboarding-dob` | [#219](https://github.com/Rajnish-J/Task-Tracker/pull/219) | ✅ Closed |
| [#215](https://github.com/Rajnish-J/Task-Tracker/issues/215) | HT-FIX-04 · Add a custom food from Settings | P1 | `fix/health-settings-add-food` | [#220](https://github.com/Rajnish-J/Task-Tracker/pull/220) | ✅ Closed |
| [#221](https://github.com/Rajnish-J/Task-Tracker/issues/221) | HT-FIX-05 · Save preferences in the database | P0 | `fix/synced-preferences` | [#223](https://github.com/Rajnish-J/Task-Tracker/pull/223) | ✅ Closed |
| [#222](https://github.com/Rajnish-J/Task-Tracker/issues/222) | HT-FIX-06 · General settings tabs in Health and Finance | P0 | `fix/general-settings-tabs` | [#224](https://github.com/Rajnish-J/Task-Tracker/pull/224) | ✅ Closed |

**Built**, one PR per sub-issue into `fixes/health-tracker`, then merged to `main` in #225.
- HT-FIX-01: a Time field in the water and meal dialogs. Migration `drizzle/0011_health_meal_logged_at.sql` adds `MealLog.loggedAt` and is applied on the dev DB. `resolveLoggedAt` is in `lib/health/log-time.ts`.
- HT-FIX-02: a `?date=` anchor with ‹ / ›, a calendar and a Today reset in the header. Every range page reads it through `getHealthView` (`lib/health/view-range.ts`).
- HT-FIX-03, root cause: the calendar's month nav was laid over the Month and Year dropdowns and swallowed presses. The nav is fixed, and date of birth is now Day / Month / Year selects.
- HT-FIX-04: "Add food" on Settings, the food catalog and All foods.
- HT-FIX-05: theme, font, week start, task defaults and chat settings are saved per user in the new `UserPreference` table (migration `0012`, `npm run db:preferences`) and merged key by key, so they follow the user to every device and tracker.
- HT-FIX-06: shared General / Appearance / Notifications settings in `components/settings/`; Health and Finance settings open on General, followed by their own tabs.

**Gaps (do later):**

- [ ] Browser check, signed in, for each PR (listed in each PR's Checks).

## Health time picker

No spec or GitHub issue. Built on `feat/health-time-picker`; merged to `main` in [#226](https://github.com/Rajnish-J/Task-Tracker/pull/226).

- A custom time picker (hour, minute, AM/PM) replaces the browser's time input for water and meals.
- Activities (steps and workouts) and weigh-ins now record a time, shown in their tables and in Recent.
- Migration `drizzle/0013_health_activity_weight_logged_at.sql` adds a nullable `loggedAt` to `ActivityLog` and `BodyMetric`. Older entries show no time.
- Editing a water entry still changes only the amount.
- Follow-up on `fix/health-date-picker`: the date fields have month and year dropdowns. Merged to `main` in [#227](https://github.com/Rajnish-J/Task-Tracker/pull/227).
- Dashboard charts (`feat/health-dashboard-chart-types`): calories is an area chart, macros a donut and hydration a progress ring. [#228](https://github.com/Rajnish-J/Task-Tracker/pull/228) into `main` is open.

## Finance Tracker

Label: `finance-tracker`. The spec documents are in [`spec/finance/`](spec/finance/). Start with the [README](spec/finance/README.md), which covers the decisions, sitemap and dependency graph.

Sub-issues carry a `priority: P0` (needed for v1) or `priority: P1` (can follow) label. All 13 specs were merged into `feat/financial-tracker` in #192–#204, then into `main` in [#205](https://github.com/Rajnish-J/Task-Tracker/pull/205).

### [Finance Tracker: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/82) · #82 · ✅ Closed

The decisions behind the finance specs, labelled `wayfinder:*`. All are closed. Details are in [`spec/finance/wayfinder-map.md`](spec/finance/wayfinder-map.md).

| # | Ticket | Kind | Status |
| - | --- | --- | --- |
| [#83](https://github.com/Rajnish-J/Task-Tracker/issues/83) | Carry-forward model | grilling | ✅ Closed |
| [#84](https://github.com/Rajnish-J/Task-Tracker/issues/84) | Which month does income count toward | grilling | ✅ Closed |
| [#85](https://github.com/Rajnish-J/Task-Tracker/issues/85) | Imported manual carry-forward rows | grilling | ✅ Closed |
| [#86](https://github.com/Rajnish-J/Task-Tracker/issues/86) | Accounts or a single pool | grilling | ✅ Closed |
| [#87](https://github.com/Rajnish-J/Task-Tracker/issues/87) | How history gets in | grilling | ✅ Closed |
| [#88](https://github.com/Rajnish-J/Task-Tracker/issues/88) | v1 scope | grilling | ✅ Closed |
| [#89](https://github.com/Rajnish-J/Task-Tracker/issues/89) | Category cleanup on import | grilling | ✅ Closed |
| [#90](https://github.com/Rajnish-J/Task-Tracker/issues/90) | Module form | grilling | ✅ Closed |
| [#91](https://github.com/Rajnish-J/Task-Tracker/issues/91) | Choose the xlsx library | research | ✅ Closed |
| [#92](https://github.com/Rajnish-J/Task-Tracker/issues/92) | Reconciliation differences: adjustment or Savings account | grilling | ✅ Closed |
| [#93](https://github.com/Rajnish-J/Task-Tracker/issues/93) | Review the proposed category mapping | task | ✅ Closed |
| [#94](https://github.com/Rajnish-J/Task-Tracker/issues/94) | Recurring items and posting mode | grilling | ✅ Closed |
| [#95](https://github.com/Rajnish-J/Task-Tracker/issues/95) | Budget amounts and budget rollover | grilling | ✅ Closed |
| [#96](https://github.com/Rajnish-J/Task-Tracker/issues/96) | Finance look and feel | prototype | ✅ Closed |

Decided by the shipped defaults:

- **#92:** Reconciliation posts an `adjustment`.
- **#93:** The proposed category set and mapping.
- **#94:** New recurring rules default to confirm.
- **#95:** No budget rollover or subcategory budgets.
- **#96:** The current amber / orange look, icons and accents.

### [Finance Spec 1 · Finance Database & Data Model](https://github.com/Rajnish-J/Task-Tracker/issues/97) · #97 · ✅ Closed

Spec document: [`spec/finance/spec 1 - finance-database-and-data-model.md`](spec/finance/spec%201%20-%20finance-database-and-data-model.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#110](https://github.com/Rajnish-J/Task-Tracker/issues/110) | FT-DB-01 · Finance enums and shared constants | P0 | ✅ Closed |
| [#111](https://github.com/Rajnish-J/Task-Tracker/issues/111) | FT-DB-02 · FinanceAccount and FinanceSettings tables | P0 | ✅ Closed |
| [#112](https://github.com/Rajnish-J/Task-Tracker/issues/112) | FT-DB-03 · FinanceCategory table and default category seed | P0 | ✅ Closed |
| [#113](https://github.com/Rajnish-J/Task-Tracker/issues/113) | FT-DB-04 · FinanceTransaction table with kind rules | P0 | ✅ Closed |
| [#114](https://github.com/Rajnish-J/Task-Tracker/issues/114) | FT-DB-05 · Budgets, recurring rules, import batches and category mappings | P0 | ✅ Closed |
| [#115](https://github.com/Rajnish-J/Task-Tracker/issues/115) | FT-DB-06 · Indexes, constraints and relation wiring | P0 | ✅ Closed |
| [#116](https://github.com/Rajnish-J/Task-Tracker/issues/116) | FT-DB-07 · Migration, apply script and verification | P0 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#192](https://github.com/Rajnish-J/Task-Tracker/pull/192).

**Gaps (do later):**

- [ ] FT-DB-01: `lib/finance/schemas.ts` must import the arrays from `lib/finance/constants.ts`. It's created in spec 5 / 13.
- [ ] FT-DB-01: no finance UI file may hard-code a raw kind string such as `"expense"`. Check this from spec 2 onward.
- [x] FT-DB-03: the default category seed uses the proposed set, kept by the decision in [#93](https://github.com/Rajnish-J/Task-Tracker/issues/93).
- [x] Spec 13: map SQLSTATE `23001` (restrict_violation), not only `23503`, to "Reassign or archive instead". The `ON DELETE RESTRICT` FKs raise `23001`.
- [x] Spec 5 / 13: enforce in the mutation layer the rules the database can't check:
  - category kind = transaction kind;
  - a subcategory belongs to its category;
  - only two category levels;
  - budgets only on top-level expense categories;
  - `openingDate` not after an account's first transaction.
- [ ] Spec text: the original `abs(amountMinor) <= 10000000000` was ₹10 crore. Both the DB and the spec now use ₹1 crore (10⁹ paise). Confirm that ₹1 crore is the intended cap.

### [Finance Spec 2 · Module Switching & Finance Shell](https://github.com/Rajnish-J/Task-Tracker/issues/98) · #98 · ✅ Closed

Spec document: [`spec/finance/spec 2 - finance-navigation-and-shell.md`](spec/finance/spec%202%20-%20finance-navigation-and-shell.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#117](https://github.com/Rajnish-J/Task-Tracker/issues/117) | FT-NAV-01 · Module registry and active-module detection | P0 | ✅ Closed |
| [#118](https://github.com/Rajnish-J/Task-Tracker/issues/118) | FT-NAV-02 · Three-module dropdown in Task Tracker and profile chips | P0 | ✅ Closed |
| [#119](https://github.com/Rajnish-J/Task-Tracker/issues/119) | FT-NAV-03 · Module switch cluster on the rails | P0 | ✅ Closed |
| [#120](https://github.com/Rajnish-J/Task-Tracker/issues/120) | FT-NAV-04 · Shared ModuleProfileChip | P1 | ✅ Closed |
| [#121](https://github.com/Rajnish-J/Task-Tracker/issues/121) | FT-NAV-05 · Finance route groups, auth guard, setup gate and metadata | P0 | ✅ Closed |
| [#122](https://github.com/Rajnish-J/Task-Tracker/issues/122) | FT-NAV-06 · FinanceShell, floating rail and finance tone | P0 | ✅ Closed |
| [#123](https://github.com/Rajnish-J/Task-Tracker/issues/123) | FT-NAV-07 · Phone dock and More sheet | P0 | ✅ Closed |
| [#124](https://github.com/Rajnish-J/Task-Tracker/issues/124) | FT-NAV-08 · FinanceHeader, month picker and URL state | P0 | ✅ Closed |
| [#125](https://github.com/Rajnish-J/Task-Tracker/issues/125) | FT-NAV-09 · Responsive, accessibility and cross-module regression pass | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#193](https://github.com/Rajnish-J/Task-Tracker/pull/193). The module registry (`lib/modules.ts`) drives every switcher. All 13 `/finance` routes exist with placeholders inside `FinanceShell`. The build, lint and tests pass; the signed-in and browser checks are still to do (see the spec's verification log).

**Gaps (do later):**

- [x] Spec 11: `FINANCE_SETUP_REQUIRED = true` in `app/(workspace)/(finance)/(app)/layout.tsx`, together with the setup wizard.
- [x] FT-TXN-03 (spec 5): `FinanceAddButton` and `?add=` deep links are wired.
- [ ] FT-NAV-09: the manual pass in a browser, signed in. That covers widths and heights, the six switch paths in both themes, `?month=` and back navigation, keyboard use, no rail flash, and no regressions in tasks or health.
- [x] [#96](https://github.com/Rajnish-J/Task-Tracker/issues/96) (look and feel): the amber / orange hue, nav icons and item accents are kept.

### [Finance Spec 3 · Ledger & Carry-Forward Engine](https://github.com/Rajnish-J/Task-Tracker/issues/99) · #99 · ✅ Closed

Spec document: [`spec/finance/spec 3 - finance-ledger-and-carry-forward.md`](spec/finance/spec%203%20-%20finance-ledger-and-carry-forward.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#126](https://github.com/Rajnish-J/Task-Tracker/issues/126) | FT-LEDGER-01 · Signed effects and pure monthly ledger builder | P0 | ✅ Closed |
| [#128](https://github.com/Rajnish-J/Task-Tracker/issues/128) | FT-LEDGER-02 · SQL monthly aggregates per account | P0 | ✅ Closed |
| [#129](https://github.com/Rajnish-J/Task-Tracker/issues/129) | FT-LEDGER-03 · Opening balances, gap months and deficits | P0 | ✅ Closed |
| [#130](https://github.com/Rajnish-J/Task-Tracker/issues/130) | FT-LEDGER-04 · Balance adjustments and reconcile-to-actual | P1 | ✅ Closed |
| [#131](https://github.com/Rajnish-J/Task-Tracker/issues/131) | FT-LEDGER-05 · Ledger unit tests | P0 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#194](https://github.com/Rajnish-J/Task-Tracker/pull/194).
- The pure builder is `lib/finance/ledger.ts`, with money helpers in `lib/finance/money.ts`.
- The SQL is in `lib/finance/ledger-queries.ts`, and the cache()d loaders are in `lib/finance/data.ts`.
- Reconcile is `reconcileAccountCore` with its dialog on the account detail page.
- The unit tests cover the ledger, money and reconcile files at 100% of lines, against a 95% gate.
- `npm run db:finance:ledger` passes on the dev DB: index use, a 1.7 ms server time, a brute-force match, and the reconcile acceptance checks.

**Gaps (do later):**

- [x] [#92](https://github.com/Rajnish-J/Task-Tracker/issues/92): reconcile posts a plain `adjustment`.
- [x] FT-OVER-02 (spec 4): `ReconcileBalanceDialog` is mounted on the account strip's actions menu.
- [ ] Specs 5 and 6: an "Adjustment" badge in transaction lists, and a "Balance adjustments" line in month statements (`MonthSummary.adjustments`).
- [ ] Specs 4, 6, 7 and 10: read balances only through `getLedger` / `getVisibleLedger` / `getMonthSummary` / `getAccountBalances`, and show `isDeficit` as "Overspent" and `isInProgress` as "so far".
- [ ] Spec 5 (the transactions UI): see the 10k / 8k example live in the UI.

### [Finance Spec 4 · Overview Page](https://github.com/Rajnish-J/Task-Tracker/issues/100) · #100 · ✅ Closed

Spec document: [`spec/finance/spec 4 - finance-overview-page.md`](spec/finance/spec%204%20-%20finance-overview-page.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#132](https://github.com/Rajnish-J/Task-Tracker/issues/132) | FT-OVER-01 · Month summary hero (carry-forward) | P0 | ✅ Closed |
| [#133](https://github.com/Rajnish-J/Task-Tracker/issues/133) | FT-OVER-02 · Account balances strip | P0 | ✅ Closed |
| [#134](https://github.com/Rajnish-J/Task-Tracker/issues/134) | FT-OVER-03 · Budget progress widget | P1 | ✅ Closed |
| [#135](https://github.com/Rajnish-J/Task-Tracker/issues/135) | FT-OVER-04 · Due recurring and recent transactions panels | P1 | ✅ Closed |
| [#136](https://github.com/Rajnish-J/Task-Tracker/issues/136) | FT-OVER-05 · Six-month mini trend and page states | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#195](https://github.com/Rajnish-J/Task-Tracker/pull/195).
- `/finance` shows the carry-forward hero, the account strip, budgets, due recurring, recent transactions and a 6-month trend for any `?month=`. Each widget loads on its own (`lib/finance/view-data.ts`), so a failing one shows an error card with Retry and the page still renders.
- The pure logic is in `lib/finance/overview.ts`, `budgets.ts` and `recurring.ts`, at 100% of lines in the coverage gate. The SQL is in `budget-queries.ts`, `recurring-queries.ts` and `transaction-queries.ts`.
- `npm run db:finance:overview` passes on the dev DB. It covers the default vs override budget, the roll-up, the recent list, Σ strip = Remaining, three concurrent posts creating one transaction, skip, and ownership.

**Built ahead of its own spec** (reused by specs 8 and 9, which added the pages, set / clear budgets and auto-posting):
- Spec 8: `resolveBudgets`, `getBudgets` and the 80% / 100% thresholds in `constants.ts`.
- Spec 9: `dueOccurrences`, `postOccurrenceCore` and `skipOccurrenceCore` with their actions. Auto-mode generation arrived with spec 9.

**Gaps (do later):**

- [x] FT-TXN-02 (spec 5): "Add transaction" and "Transfer" in the account menu open the add dialog with that account chosen.
- [ ] FT-TXN-05 (spec 5): a recent row on the Overview still opens the Transactions page for the month instead of the edit dialog. `TransactionListItem` has no ids yet.
- [x] Spec 9: deleting a posted transaction marks its occurrence `skipped` (spec 5), and undo marks it posted again.
- [x] Spec 9: auto-mode rules are posted by the layout (spec 9).
- [x] Spec 8: the Budgets page and set/clear budget actions (done in spec 8; the Overview's "Set monthly budgets" link now opens the page).
- [ ] Browser check, signed in: the hero against the Months row, month switching without a reload, Post / Skip refreshing every widget, the empty state, a bar click on the trend, and a phone width.

### [Finance Spec 5 · Transactions Page & Add/Edit/Delete](https://github.com/Rajnish-J/Task-Tracker/issues/101) · #101 · ✅ Closed

Spec document: [`spec/finance/spec 5 - finance-transactions.md`](spec/finance/spec%205%20-%20finance-transactions.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#137](https://github.com/Rajnish-J/Task-Tracker/issues/137) | FT-TXN-01 · Transaction schemas, mutation cores and server actions | P0 | ✅ Closed |
| [#138](https://github.com/Rajnish-J/Task-Tracker/issues/138) | FT-TXN-02 · Add transaction dialog | P0 | ✅ Closed |
| [#139](https://github.com/Rajnish-J/Task-Tracker/issues/139) | FT-TXN-03 · Global Add button and ?add= deep links | P0 | ✅ Closed |
| [#140](https://github.com/Rajnish-J/Task-Tracker/issues/140) | FT-TXN-04 · Transactions page table, filters and search | P0 | ✅ Closed |
| [#141](https://github.com/Rajnish-J/Task-Tracker/issues/141) | FT-TXN-05 · Edit transaction dialog | P0 | ✅ Closed |
| [#142](https://github.com/Rajnish-J/Task-Tracker/issues/142) | FT-TXN-06 · Delete with undo and multi-select delete | P0 | ✅ Closed |
| [#143](https://github.com/Rajnish-J/Task-Tracker/issues/143) | FT-TXN-07 · Repeat transaction | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#196](https://github.com/Rajnish-J/Task-Tracker/pull/196).
- Write path: `transactionSchema`, `updateTransactionSchema` and the bulk and delete schemas (`lib/finance/schemas.ts`), the cores in `lib/finance/mutations.ts` (create, update, delete, restore, bulk update) and the actions in `app/finance-actions.ts`. Every core checks ownership, archived state, category kind and subcategory parent, and answers "not found" for another user's id.
- Undo: `lib/finance/undo-token.ts`, an HMAC token holding up to 200 row snapshots for two minutes. Deleting a recurring-posted row marks its occurrence `skipped`; undo marks it posted again.
- UI: one add / edit dialog mounted once in `FinanceShell` (a Sheet on phones), the header split "+ Add" with `n` / `i` shortcuts, `?add=` deep links with prefills, the filtered Transactions list (table on desktop, cards on phones) with cursor paging, and a bulk bar.
- The pure logic is in `lib/finance/transaction-form.ts`, `transaction-filters.ts` and `bulk-selection.ts`, with unit tests.
- `npm run db:finance:transactions` passes on the dev DB: ownership, kind rules, the 10k / 8k carry-forward example after an edit, delete + undo with identical balances for 200 rows, partial restore, paging over 230 rows, the escaped search and the recent combinations.

**Gaps (do later):**

- [x] FT-SET-03 (spec 11): the "+ New category" and "+ New subcategory" chips in the add dialog create in place and select the result.
- [x] FT-RECUR-01 (spec 9): the row menu's "Make recurring".
- [ ] Browser check, signed in: add in four interactions, `/finance/budgets?add=expense&category=<id>` and Back, an edit moving Feb's carry-forward, delete + Undo, shift-click, filters across reload, and the phone layout (card list, the dialog footer above the dock).
- [x] Spec 8: budget rows link to `?add=expense&category=<id>` (the Add button on each row).

### [Finance Spec 6 · Months Page & Month Statement](https://github.com/Rajnish-J/Task-Tracker/issues/102) · #102 · ✅ Closed

Spec document: [`spec/finance/spec 6 - finance-months-and-statements.md`](spec/finance/spec%206%20-%20finance-months-and-statements.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#144](https://github.com/Rajnish-J/Task-Tracker/issues/144) | FT-MONTH-01 · Months page: the carry-forward chain | P0 | ✅ Closed |
| [#145](https://github.com/Rajnish-J/Task-Tracker/issues/145) | FT-MONTH-02 · Month statement page | P0 | ✅ Closed |
| [#146](https://github.com/Rajnish-J/Task-Tracker/issues/146) | FT-MONTH-03 · Carried-forward drill-down | P1 | ✅ Closed |
| [#147](https://github.com/Rajnish-J/Task-Tracker/issues/147) | FT-MONTH-04 · Month navigation, gap months and per-account view | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#197](https://github.com/Rajnish-J/Task-Tracker/pull/197).
- Months chain (`/finance/months`): newest first from the shared ledger, gap months collapsed, year separators with totals, an Adjustments column only when some month has one, deficit rows badged "Overspent", `?account=` for one account's chain. Table on desktop, cards on phones.
- Statement (`/finance/months/[month]`): the carry-forward equation (shared with the Overview hero), opening line, days with running balances, spent by category (click to filter), adjustments, closing line, Prev / Next, a gap-month state, and `?account=` with per-side transfers. Rows reuse the edit dialog and delete with Undo. Print hides the rail, dock and header controls.
- Drill-down: every Carried forward figure (hero, chain, all-accounts statement) opens a popover built by the pure `explainCarryForward`; its figures add up exactly to the carried value.
- The pure logic is in `lib/finance/months.ts` and `carry-forward.ts`, with unit tests. `npm run db:finance:months` passes on the dev DB: chain links, statements balance (total and per account), transfers, an old edit moving every later opening, and the drill-down sums.

**Gaps (do later):**

- [x] FT-SET-05 (spec 11): "Export this month" on the statement downloads that month as Excel.
- [ ] When an account opens mid-history, that month's Carried forward is the previous Remaining plus the new opening balance (the drill-down says so). The spec's "equals the previous row's Remaining" holds for every other month.
- [ ] The Carried forward figure is not a button on the phone cards of the chain (the whole card is a link) or on a single account's statement (the drill-down is all-accounts).
- [ ] Browser check, signed in: 100+ months scrolling, row click, account filter, gap row, deficit badge, inline edit / delete on the statement, Prev / Next ends, popover by keyboard, print preview, phone layout.

### [Finance Spec 7 · Accounts Pages](https://github.com/Rajnish-J/Task-Tracker/issues/103) · #103 · ✅ Closed

Spec document: [`spec/finance/spec 7 - finance-accounts.md`](spec/finance/spec%207%20-%20finance-accounts.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#148](https://github.com/Rajnish-J/Task-Tracker/issues/148) | FT-ACCT-01 · Accounts page and account CRUD | P0 | ✅ Closed |
| [#149](https://github.com/Rajnish-J/Task-Tracker/issues/149) | FT-ACCT-02 · Opening balance editing | P0 | ✅ Closed |
| [#150](https://github.com/Rajnish-J/Task-Tracker/issues/150) | FT-ACCT-03 · Transfer flow | P0 | ✅ Closed |
| [#151](https://github.com/Rajnish-J/Task-Tracker/issues/151) | FT-ACCT-04 · Account detail page | P1 | ✅ Closed |
| [#152](https://github.com/Rajnish-J/Task-Tracker/issues/152) | FT-ACCT-05 · Archive and delete rules | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#198](https://github.com/Rajnish-J/Task-Tracker/pull/198).
- Accounts (`/finance/accounts`): cards with icon, balance, this month's change and a 6-month sparkline, a total row (the ledger's total closing, equal to the Overview hero's Remaining), "+ Add account", drag to reorder by pointer or keyboard. Names are unique per user ignoring case and emoji; the first account becomes the default.
- Opening balance and "As of" date in the account dialog (negative allowed, empty date = from the first transaction). The date may not pass the account's first transaction (the error names it), and an impact note says what the change does to the months.
- Transfer dialog (From / To / amount / date / note, swap, balances now and after) through the same action as the Transfer tab; archived accounts are refused.
- Detail page: header actions, balance line chart (12 months or all time), the account's own chain and its month's transactions. Archived accounts show a banner with Unarchive and a read-only list.
- Archive (keeps every month, clears the default), delete (only with no transactions or recurring rules), and "Move transactions to…" in one DB transaction, refused with the rows listed when a transfer would point at itself.
- `npm run db:finance:accounts` passes on the dev DB.

**Gaps (do later):**

- [ ] The spec says delete is also blocked by budgets; budgets have no account column in the schema, so only transactions and recurring rules are checked.
- [ ] Moving transactions does not move recurring rules, so delete stays blocked until those are changed (spec 9).
- [ ] An account with an undated opening balance whose transactions are all moved away loses its opening from the totals (the opening follows the first transaction). Set the date first.
- [ ] Browser check, signed in: drag reorder with mouse and keyboard, the dialogs on a phone, the detail chart in dark mode, archive / unarchive / delete / move flows.

### [Finance Spec 8 · Budgets Page](https://github.com/Rajnish-J/Task-Tracker/issues/104) · #104 · ✅ Closed

Spec document: [`spec/finance/spec 8 - finance-budgets.md`](spec/finance/spec%208%20-%20finance-budgets.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#153](https://github.com/Rajnish-J/Task-Tracker/issues/153) | FT-BUDGET-01 · Budget data layer (default + month override) | P0 | ✅ Closed |
| [#154](https://github.com/Rajnish-J/Task-Tracker/issues/154) | FT-BUDGET-02 · Budgets page: budget vs actual | P0 | ✅ Closed |
| [#155](https://github.com/Rajnish-J/Task-Tracker/issues/155) | FT-BUDGET-03 · Overspend warnings across pages | P1 | ✅ Closed |
| [#156](https://github.com/Rajnish-J/Task-Tracker/issues/156) | FT-BUDGET-04 · Copy last month and bulk edit | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#199](https://github.com/Rajnish-J/Task-Tracker/pull/199).
- Budgets (`/finance/budgets`) for any `?month=`: a summary strip (budgeted, spent, remaining or over by, categories over), a days-left line ("12 days left · ₹X/day") for the current month, and a row per budgeted category (a card on phones) with a meter, spent / budget, remaining or "Over by", a Default / This month only tag, Add (opens the add dialog for the category) and Edit. Rows link to the month's transactions for that category. Totals come from the same resolver as the Overview widget.
- Edit dialog (bottom sheet on phones): amount, "Every month / <month> only" toggle, Clear budget / Remove override. Meters move before the server answers and snap back if it refuses. Spend with no budget lists "Set budget"; categories with history show "Avg last 6 months: ₹X" with a one-click Use.
- `setBudget` / `clearBudget` through Zod and cores: top-level, active expense categories of the session user only (others are refused; another user's id as not found). Archived categories keep their budget, hidden.
- Warnings: the add dialog shows "Food: ₹6,200 of ₹8,000 used · this makes it 84%"; `addTransaction` returns a warning only when a current-month expense crosses into 80% or over 100% (one per crossing, none for past months); a dot on Budgets in the rail and dock while any category is over this month.
- Copy from last month (preview first, confirms before replacing overrides, labelled as back-filling for past months), "Make these the defaults", and "Edit all" in one DB transaction.
- `npm run db:finance:budgets` passes on the dev DB; `db:finance:overview` still passes. The pure logic is in `lib/finance/budgets.ts` (100% of lines).

**Gaps (do later):**

- [ ] Browser check, signed in: the page at desktop and phone widths and in dark mode, inline edit moving meters without a reload, the add-dialog hint and toast at 80% / 100%, the rail and dock dot, copy / promote / edit all, and the Add button opening the dialog.
- [ ] Editing a transaction does not warn (only adds do), and the toast is decided before the insert, so two adds at once could both warn.
- [x] Budget rollover and subcategory budgets are out of scope (decided in [#95](https://github.com/Rajnish-J/Task-Tracker/issues/95)).

### [Finance Spec 9 · Recurring Page](https://github.com/Rajnish-J/Task-Tracker/issues/105) · #105 · ✅ Closed

Spec document: [`spec/finance/spec 9 - finance-recurring.md`](spec/finance/spec%209%20-%20finance-recurring.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#157](https://github.com/Rajnish-J/Task-Tracker/issues/157) | FT-RECUR-01 · Recurring rules CRUD and "make recurring" | P0 | ✅ Closed |
| [#158](https://github.com/Rajnish-J/Task-Tracker/issues/158) | FT-RECUR-02 · Idempotent monthly generation | P0 | ✅ Closed |
| [#159](https://github.com/Rajnish-J/Task-Tracker/issues/159) | FT-RECUR-03 · Recurring page and due list | P0 | ✅ Closed |
| [#160](https://github.com/Rajnish-J/Task-Tracker/issues/160) | FT-RECUR-04 · Suggestions from history | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#200](https://github.com/Rajnish-J/Task-Tracker/pull/200).
- Rules: `createRule`, `updateRule`, `pauseRule`, `resumeRule`, `deleteRule` through Zod and cores (the session user's own accounts and categories only). Editing never changes what a rule already posted; deleting keeps posted transactions with the recurring link cleared; resuming starts from the current month, so nothing is back-filled. "Make recurring" in the transaction row menu prefills the rule dialog (next month, or this month for an older row).
- Generation is lazy: `generateAutoOccurrencesCore` runs from the finance layout, claims each (rule, month) with ON CONFLICT DO NOTHING under the ledger lock, and posts missed months too. An auto rule on an archived account becomes a confirm item. Confirm items are posted or skipped from the Recurring page or the Overview card, which share one row component.
- `/finance/recurring`: monthly commitment line, Due this month (Post, Skip, confirmed Post all), Upcoming (30 days, read-only), Looks recurring (suggestions: ≥3 of the last 6 months, amount within 20%, day within 7; Create rule prefills the dialog, Dismiss is kept in localStorage) and the rules table.
- `npm run db:finance:recurring` passes on the dev DB (CRUD, ownership, concurrent generation, no back-fill, suggestions). The pure logic is in `lib/finance/recurring.ts`.

**Gaps (do later):**

- [ ] Browser check, signed in: the page at desktop and phone widths and in dark mode, the rule dialog, "Make recurring", Post all, and suggestions with the imported data (salary, Spotify and mobile recharge should appear).
- [ ] Auto items are posted while the layout renders, so a page rendered in the same request may not show them until the next navigation.
- [ ] Post all uses each rule's amount; amounts edited in a card are not used.
- [x] New recurring rules default to confirm (decided in [#94](https://github.com/Rajnish-J/Task-Tracker/issues/94)).

### [Finance Spec 10 · Reports Page](https://github.com/Rajnish-J/Task-Tracker/issues/106) · #106 · ✅ Closed

Spec document: [`spec/finance/spec 10 - finance-reports.md`](spec/finance/spec%2010%20-%20finance-reports.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#161](https://github.com/Rajnish-J/Task-Tracker/issues/161) | FT-REPORT-01 · Reports page frame, range and account filters | P0 | ✅ Closed |
| [#162](https://github.com/Rajnish-J/Task-Tracker/issues/162) | FT-REPORT-02 · Income vs expense and savings-rate chart | P0 | ✅ Closed |
| [#163](https://github.com/Rajnish-J/Task-Tracker/issues/163) | FT-REPORT-03 · Balance over time chart | P1 | ✅ Closed |
| [#164](https://github.com/Rajnish-J/Task-Tracker/issues/164) | FT-REPORT-04 · Category breakdown and category trend | P0 | ✅ Closed |
| [#165](https://github.com/Rajnish-J/Task-Tracker/issues/165) | FT-REPORT-05 · Top spends and month comparison | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#201](https://github.com/Rajnish-J/Task-Tracker/pull/201).
- `/finance/reports`: `?range=3m|6m|12m|ytd|all` (default 12m, a bad value is redirected to its canonical form) and `?account=`, both in the URL. One loader, `getReportData`, runs the ledger, the category sums per month, the adjustments and the top spends in one `Promise.all`. A range longer than history starts at the first month and says so.
- KPI row: income, spent, net saved, savings rate, average monthly spend, balance now, all summed from the ledger months the Months page lists.
- Charts (recharts, one blue/orange palette, tooltips, a screen-reader table each): income vs expense with a net line (a month opens on click, gap months stay as zero bars); balance over time with a "By account" toggle, ringed adjustment points and a zero line; category breakdown (top 8 + Other, subcategories expand, Spending / Income tab, archived hint) and a top-5 stacked trend that a category click filters; top 10 spends (each opens the edit dialog) and this month vs the average of the earlier months, hidden under 2 months.
- `npm run db:finance:reports` passes on the dev DB (KPIs = Months rows, category totals = spent, transfers and adjustments excluded, account filter, ownership). The pure logic is in `lib/finance/reports.ts`.

**Gaps (do later):**

- [ ] Browser check, signed in: the page at desktop and phone widths and in dark mode, range switching with back/forward, the deficit month, chart click-through, the By account toggle, and a top spend opening its edit dialog.
- [ ] The comparison averages the months before the current one in the range, not the range including it (the spec's wording is ambiguous).

### [Finance Spec 11 · Settings, Categories, Setup & Export](https://github.com/Rajnish-J/Task-Tracker/issues/107) · #107 · ✅ Closed

Spec document: [`spec/finance/spec 11 - finance-settings-setup-and-export.md`](spec/finance/spec%2011%20-%20finance-settings-setup-and-export.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#166](https://github.com/Rajnish-J/Task-Tracker/issues/166) | FT-SET-01 · First-run setup wizard | P0 | ✅ Closed |
| [#167](https://github.com/Rajnish-J/Task-Tracker/issues/167) | FT-SET-02 · Settings page | P1 | ✅ Closed |
| [#168](https://github.com/Rajnish-J/Task-Tracker/issues/168) | FT-SET-03 · Categories page | P0 | ✅ Closed |
| [#169](https://github.com/Rajnish-J/Task-Tracker/issues/169) | FT-SET-04 · Category merge, reorder and archive | P1 | ✅ Closed |
| [#170](https://github.com/Rajnish-J/Task-Tracker/issues/170) | FT-SET-05 · Excel export | P1 | ✅ Closed |
| [#171](https://github.com/Rajnish-J/Task-Tracker/issues/171) | FT-SET-06 · CSV export and export route | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#202](https://github.com/Rajnish-J/Task-Tracker/pull/202).
- Setup: `/finance/setup` is a three-step wizard (how to start, accounts with opening balances and an "as of" date, default categories with a checkbox each). `completeFinanceSetupCore` runs in one transaction under the ledger lock and is idempotent (a second or concurrent submit changes nothing; an account that already has the name is left alone). "Import from Excel" seeds every default and a Bank account, then goes to `/finance/import`. `FINANCE_SETUP_REQUIRED` is now `true`.
- Settings: default account (the add dialog already preselects it) and the "Delete all finance data" danger zone (type `DELETE`; one transaction; only finance tables; lands on `/finance/setup`).
- Categories: tree under Expense / Income tabs with usage, create / edit / delete for both levels, emoji and colour pickers. Names are unique among siblings ignoring case and emoji, two levels only, a child's kind is its parent's. Delete is refused while a transaction, budget, recurring rule or saved mapping uses it, naming the counts and offering Merge or Archive.
- Merge, reorder, archive: merge (category into category, or subcategory into a category or subcategory) previews every count, adds budgets together only after a tick, moves subcategories (same-named ones merge) and never changes a month's Income, Spent or carried-forward totals. Drag to reorder within a list (dnd-kit, keyboard too). Archive hides a category and its subcategories from pickers and keeps them in history.
- Export: `GET /finance/settings/export?format=xlsx|csv&from=&to=&account=` (401 JSON without a session). Excel has Summary, one sheet per month and "All transactions"; CSV is one flat table with a BOM and a formula guard. Settings has the export card, and the statement's "Export this month" works. `exceljs` is added to `package.json` and both lockfiles.
- `npm run db:finance:settings` passes on the dev DB (setup idempotency under concurrent submits, settings, category rules, merge totals, reorder, archive, workbook shape and Summary = Months page, CSV). The pure logic is in `lib/finance/category-merge.ts`, `export-format.ts` and `export-csv.ts`.

**Gaps (do later):**

- [ ] Browser check, signed in: the setup wizard (both paths) at desktop and phone widths and in dark mode, the categories tree with drag to reorder, the merge dialog, the "+ New category" chip, and the export downloads opening in Excel.
- [ ] "Show paise" on Settings is not built: it needs a column on `FinanceSettings` and `formatMoney` is used by server and client code.
- [x] The round-trip test (re-importing an exported file creates 0 rows) is in `npm run db:finance:import` (spec 12). Its month sheets add an Account column to the monthly-sheets layout, which the importer's header detection must accept.
- [ ] Archived categories show in the manager (dimmed, with a badge); there is no "hide archived" filter.
- [ ] Merge has no undo, by design: the confirmation shows every count.
- [x] The wizard seeds the proposed category set, kept by the decision in [#93](https://github.com/Rajnish-J/Task-Tracker/issues/93).

### [Finance Spec 12 · Excel Import Page](https://github.com/Rajnish-J/Task-Tracker/issues/108) · #108 · ✅ Closed

Spec document: [`spec/finance/spec 12 - finance-excel-import.md`](spec/finance/spec%2012%20-%20finance-excel-import.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#172](https://github.com/Rajnish-J/Task-Tracker/issues/172) | FT-IMPORT-01 · xlsx parsing service | P0 | ✅ Closed |
| [#173](https://github.com/Rajnish-J/Task-Tracker/issues/173) | FT-IMPORT-02 · Format detection and monthly-sheets adapter | P0 | ✅ Closed |
| [#174](https://github.com/Rajnish-J/Task-Tracker/issues/174) | FT-IMPORT-03 · Money Manager adapter | P0 | ✅ Closed |
| [#175](https://github.com/Rajnish-J/Task-Tracker/issues/175) | FT-IMPORT-04 · Category and account mapping | P0 | ✅ Closed |
| [#176](https://github.com/Rajnish-J/Task-Tracker/issues/176) | FT-IMPORT-05 · Checkpoints: opening balances and adjustments | P0 | ✅ Closed |
| [#177](https://github.com/Rajnish-J/Task-Tracker/issues/177) | FT-IMPORT-06 · Duplicate and re-import detection | P0 | ✅ Closed |
| [#178](https://github.com/Rajnish-J/Task-Tracker/issues/178) | FT-IMPORT-07 · Import wizard UI | P0 | ✅ Closed |
| [#179](https://github.com/Rajnish-J/Task-Tracker/issues/179) | FT-IMPORT-08 · Import history and undo import | P1 | ✅ Closed |
| [#180](https://github.com/Rajnish-J/Task-Tracker/issues/180) | FT-IMPORT-09 · Initial load runbook for the two workbooks | P0 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#203](https://github.com/Rajnish-J/Task-Tracker/pull/203).
- Parsing: `readWorkbook` wraps exceljs (server only) and returns rows of primitive cells. A CSV, a password-protected file, a corrupt zip, more than 5 MB, 20,000 rows or 60 sheets each give a typed `ImportError` with a message, not a 500. `detectFormat` picks `monthly_sheets` or `money_manager`; headers match ignoring case, spacing and punctuation. The monthly adapter also reads this app's own export (Account column, signed amounts, `Bank → Cash` transfers).
- Mapping: the default table is data in `lib/finance/import/mapping.ts`; resolution is saved, then default, then exact name, then unmapped. A default whose target category the user deleted becomes unmapped. Used mappings are saved on commit (`ON CONFLICT DO UPDATE`). "Create account" for a name that already exists reuses that account.
- Checkpoints: income rows whose category says "carry forward" or whose description says "previous/last month balance", "carried forwarded" or "remaining cash forwarded". Each is compared with the computed balance at the start of its date (earlier rows, plus an adjustment already posted that day, so re-importing the same file matches instead of posting again).
- Duplicates: sha256 fingerprint of date, kind, amount, mapped accounts, normalized description and occurrence index, stored on the transaction. A fingerprint hit is "already imported"; a same account, kind and amount within one day is a "possible duplicate", excluded by default.
- Wizard: five steps; the file and decisions stay in the browser and are re-sent on every change; the server re-parses and calls the one pure `buildPlan`, so the review is exactly what a commit writes. Commit also checks the file's sha256 ("The file changed since preview. Please re-upload."). One transaction under the ledger lock. The server-action body limit is now 6 MB.
- History and undo: `/finance/import` lists batches; undo deletes the batch's rows (edited ones too, with a warning), restores opening balances it set, keeps saved mappings and created accounts, and is blocked while a later import's adjustments or opening balances were built on it.
- `npm run db:finance:import` passes on the dev DB with the anonymised fixtures (`lib/finance/__tests__/import/fixtures`, made by `scripts/make-import-fixtures.ts`): File A 952 new / 4 checkpoints, File B 206 new / 2 checkpoints, Bank ₹2,63,170.00, Cash ₹2,549.00, Oct 2024 to Feb 2025 as gap months carrying ₹174, re-importing either file or the app's own export inserts 0 rows, undo restores everything.

**Gaps (do later):**

- [ ] Browser check, signed in: the wizard at desktop and phone widths and in dark mode, drag and drop, the mapping pickers with "Create", the Review list with a large file, the leave-page prompt, and the undo dialog.
- [ ] The Review row list pages ("Show 200 more") inside a `ScrollArea` instead of virtualising, because the `ScrollArea` doesn't expose scroll position. Fine for the 20,000-row cap, not as smooth as true virtualisation.
- [ ] Possible duplicates show the matching transaction as text, not a side-by-side card.
- [x] Reconciliation differences post as adjustments (decided in [#92](https://github.com/Rajnish-J/Task-Tracker/issues/92)).
- [x] The proposed default category mapping is kept (decided in [#93](https://github.com/Rajnish-J/Task-Tracker/issues/93)).
- [ ] Real-data run: import the real workbooks in the app and compare with the Money Manager app's balances (any difference is a real-world reconciliation, FT-LEDGER-04).

### [Finance Spec 13 · Finance Validation & Quality](https://github.com/Rajnish-J/Task-Tracker/issues/109) · #109 · ✅ Closed

Spec document: [`spec/finance/spec 13 - finance-validation-and-quality.md`](spec/finance/spec%2013%20-%20finance-validation-and-quality.md)

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#181](https://github.com/Rajnish-J/Task-Tracker/issues/181) | FT-VALID-01 · Zod schema catalog | P0 | ✅ Closed |
| [#182](https://github.com/Rajnish-J/Task-Tracker/issues/182) | FT-VALID-02 · Business rules and cross-field validation | P0 | ✅ Closed |
| [#183](https://github.com/Rajnish-J/Task-Tracker/issues/183) | FT-VALID-03 · Ownership, authorization and personal-only enforcement | P0 | ✅ Closed |
| [#184](https://github.com/Rajnish-J/Task-Tracker/issues/184) | FT-VALID-04 · Error handling and user-facing messages | P0 | ✅ Closed |
| [#185](https://github.com/Rajnish-J/Task-Tracker/issues/185) | FT-VALID-05 · Automated tests | P1 | ✅ Closed |
| [#186](https://github.com/Rajnish-J/Task-Tracker/issues/186) | FT-VALID-06 · Manual QA matrix and non-functional checks | P1 | ✅ Closed |

**Merged** into `feat/financial-tracker` in [#204](https://github.com/Rajnish-J/Task-Tracker/pull/204).
