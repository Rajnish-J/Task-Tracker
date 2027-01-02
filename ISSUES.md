# Issues index

Every spec issue and its sub-issues on GitHub, grouped by module.
Each spec's sub-issues are linked on GitHub, so the spec issue shows their progress.

- **Repository issues:** https://github.com/Rajnish-J/Task-Tracker/issues
- **Last updated:** 2026-12-24. ✅ means closed. ⬜ means not started.

## Summary

| Module | Spec issues | Sub-issues closed | State |
| --- | --- | --- | --- |
| Task Tracker | – | – | Shipped on `main` (PRs #1–#4); no spec issues yet |
| Health Tracker | 10 of 10 closed | 61 of 61 | Merged to `main` in [#191](https://github.com/Rajnish-J/Task-Tracker/pull/191) |
| Health Tracker fixes | 1 of 1 closed | 6 of 6 | Merged to `main` in [#225](https://github.com/Rajnish-J/Task-Tracker/pull/225); Google Fit ruled out of scope |
| Finance Tracker | 13 of 13 closed | 76 of 76 | Merged to `main` in [#205](https://github.com/Rajnish-J/Task-Tracker/pull/205); all decisions closed |
| Mobile date & time pickers | – | – | Built on `feat/android-app`, not committed. See [the section below](#mobile-date--time-pickers) |
| Android App | 12 of 15 closed (#252–#266) · map [#229](https://github.com/Rajnish-J/Task-Tracker/issues/229) | 95 of 102 (#267–#368) | Merged to `main` in [#384](https://github.com/Rajnish-J/Task-Tracker/pull/384). Specs 2, 3 and 15 are open; see [Android App](#android-app) |
| Chat Assistant | 2 of 5 · map [#387](https://github.com/Rajnish-J/Task-Tracker/issues/387), specs #397, #399, #401, #403, #405 | 45 of 48 (#406–#453) | All five specs are merged into `develop`; 3 to 5 in [#460](https://github.com/Rajnish-J/Task-Tracker/pull/460). Open: #438, #441, #444. See [Chat Assistant](#chat-assistant) |

The Android App and Chat Assistant issues are open on GitHub. The Health and Finance issues are closed, but closing them did not finish the items below.

## Outstanding after close

- [ ] Signed-in browser QA for [health](spec/qa/health-qa-matrix.md), [finance](spec/qa/finance-qa-matrix.md) and the health fixes: not run.
- [ ] Health QA gates A4 (production build, see CI) and A8 (two-user database test) are not recorded.
- [ ] "Show paise" on Finance Settings is not built.
- [ ] Real-data import of the two workbooks, compared with the Money Manager balances.
- [ ] The smaller gaps listed as unchecked under each spec below.
- [ ] Health time picker: apply migration `0013` (`npm run db:health`) to each database before deploying, then browser QA. See [the section below](#health-time-picker).
- [ ] Mobile date & time pickers: browser check in Chrome's device mode and on a real phone. See [the section below](#mobile-date--time-pickers).

## Task Tracker

No spec issues on GitHub yet. The module was built before the spec process and shipped to `main` in these PRs:

| PR | What it shipped |
| --- | --- |
| [#1](https://github.com/Rajnish-J/Task-Tracker/pull/1) | Scaffold |
| [#2](https://github.com/Rajnish-J/Task-Tracker/pull/2) | Timelines, task and dashboard changes |
| [#3](https://github.com/Rajnish-J/Task-Tracker/pull/3) | Phase two |
| [#4](https://github.com/Rajnish-J/Task-Tracker/pull/4) | Chat assistant on Groq, with saved conversations |

Phone use of the Task Tracker (and of Health and Finance) is now charted as the [Android App](#android-app) effort. It replaces the earlier **Task Tracker mobile experience** map, which was never saved or posted.

Improving the chat assistant from #4 is charted as the [Chat Assistant](#chat-assistant) effort.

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
- Dashboard charts (`feat/health-dashboard-chart-types`): calories is an area chart, macros a donut and hydration a progress ring. Merged to `main` in [#228](https://github.com/Rajnish-J/Task-Tracker/pull/228).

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

## Mobile date & time pickers

No spec or GitHub issue. Built on `feat/android-app` and not committed yet; it reaches `main` with the Android App PR.

**Problem.** In Chrome's mobile view and on phones, the date and time pickers broke in four ways:
- they closed before a value was chosen;
- the hour, minute and AM/PM columns wouldn't scroll or select;
- the calendar's month/year dropdown failed;
- they opened partly off-screen.

**Cause.**
- Every picker was an anchored Base UI Popover, portalled to `<body>` and opened from inside a modal Dialog or Sheet. The calendar's month/year control was a second portalled Select inside it.
- Under touch, Base UI skips the scroll lock for touch-opened popups and dismisses them on swipes it reads as outside presses. It also drops item-aligned Select positioning.
- The anchor sat inside full-height phone dialogs and bottom sheets, with no room for the popup.

**Fix.**
- `hooks/use-picker-sheet.ts` is true below 768px or on touch-only screens (`(hover: none) and (pointer: coarse)`). Like `useIsMobile`, it is false on the server.
- `components/ui/picker-surface.tsx` shows a popover on desktop and a bottom sheet on phones. The sheet is a nested Base UI dialog with a max height of 85svh and safe-area padding. The picker lives inside the sheet's own DOM, so the sheet owns focus, scrolling and dismissal.
- These pickers now open through it:
  - `components/ui/date-picker.tsx`;
  - `components/ui/time-picker.tsx`;
  - the health header's day picker (`components/health/health-range-filter.tsx`).
- Their props are unchanged, so every form keeps working:
  - health: water, meal, activity, weight;
  - finance: transaction, transfer, account, reconcile, setup, filters;
  - tasks: create, details, card, project form.
- Time columns on phones have 44px targets and a taller column that snaps to each value (`snap-y snap-mandatory`, `touch-pan-y`).
- The calendar on phones has bigger day cells. Its month/year dropdowns are a styled native `<select>`, so the phone opens its own option list. Desktop keeps the app's Select.
- The Android app never uses a web picker: dates and times use Android's system dialogs (AND-UI-01).

**Checks.** `npx tsc --noEmit` and eslint pass. `npm test` has 933 passed and 1 failed. The failure is `lib/finance/__tests__/ownership.test.ts` › "resolves the user from the session in every action that writes". That test only reads `app/finance-actions.ts`, which is identical to `main`; its regex finds no `async function ruleAction` in that file.

**Gaps (do later):**

- [ ] Browser check, signed in, in Chrome's device mode (Pixel 7 and 360px) and on a real phone:
  - every form listed above;
  - the month/year jump;
  - the no-future-time rule on today;
  - the sheet's close button and backdrop;
  - popovers still at desktop width.
- [ ] The `ownership.test.ts` failure above: check it on CI, and if it's line endings, make the test's regex accept `\r\n`.

## Chat Assistant

Label: `chat`. The plan is in [`spec/chat/README.md`](spec/chat/README.md). It covers the chat page, the floating widget and the Android chat.

Each spec is built on its own branch from `develop`.

### [Chat Assistant: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/387) · #387 · ⬜ Open

Map document: [`spec/chat/wayfinder-map.md`](spec/chat/wayfinder-map.md)

| # | Ticket | Type | Status |
| - | --- | --- | --- |
| [#388](https://github.com/Rajnish-J/Task-Tracker/issues/388) | Rewrite the chat or rebuild the middle | grilling | ✅ Closed |
| [#389](https://github.com/Rajnish-J/Task-Tracker/issues/389) | Who owns a reply | grilling | ✅ Closed |
| [#390](https://github.com/Rajnish-J/Task-Tracker/issues/390) | How tools are offered and deletes confirmed | grilling | ✅ Closed |
| [#391](https://github.com/Rajnish-J/Task-Tracker/issues/391) | AI provider plan and allowance | grilling | ⬜ Open |
| [#392](https://github.com/Rajnish-J/Task-Tracker/issues/392) | Backup model | grilling | ⬜ Open |
| [#393](https://github.com/Rajnish-J/Task-Tracker/issues/393) | Reply when the page closes | grilling | ✅ Closed |
| [#394](https://github.com/Rajnish-J/Task-Tracker/issues/394) | Live site timing | task | ⬜ Open |
| [#395](https://github.com/Rajnish-J/Task-Tracker/issues/395) | One-trip queries with row-level security | research | ⬜ Open |
| [#396](https://github.com/Rajnish-J/Task-Tracker/issues/396) | Look of action rows and task cards | prototype | ⬜ Open |

### [Chat Spec 1 · Sending Messages & Tests](https://github.com/Rajnish-J/Task-Tracker/issues/397) · #397 · ✅ Closed

Spec document: [`spec/chat/spec 1 - sending-and-tests.md`](spec/chat/spec%201%20-%20sending-and-tests.md) · Branch: `feat/chat-sending`

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#406](https://github.com/Rajnish-J/Task-Tracker/issues/406) | CHAT-TEST-01 · Scripted AI for tests | P0 | ✅ Closed |
| [#407](https://github.com/Rajnish-J/Task-Tracker/issues/407) | CHAT-TEST-02 · Browser tests for the main chat flows | P0 | ✅ Closed |
| [#408](https://github.com/Rajnish-J/Task-Tracker/issues/408) | CHAT-TEST-03 · Unit tests for history, tools and the stream | P0 | ✅ Closed |
| [#409](https://github.com/Rajnish-J/Task-Tracker/issues/409) | CHAT-TEST-04 · Run chat tests on every pull request | P0 | ✅ Closed |
| [#410](https://github.com/Rajnish-J/Task-Tracker/issues/410) | CHAT-SEND-01 · The first message in a new chat gets its reply | P0 | ✅ Closed |
| [#411](https://github.com/Rajnish-J/Task-Tracker/issues/411) | CHAT-SEND-02 · Block sending while a chat is loading | P0 | ✅ Closed |
| [#412](https://github.com/Rajnish-J/Task-Tracker/issues/412) | CHAT-SEND-03 · Do not run unanswered messages later | P0 | ✅ Closed |
| [#413](https://github.com/Rajnish-J/Task-Tracker/issues/413) | CHAT-SEND-04 · Keep the typed text when sending fails | P1 | ✅ Closed |
| [#414](https://github.com/Rajnish-J/Task-Tracker/issues/414) | CHAT-SEND-05 · “Chat not found” page | P1 | ✅ Closed |

### [Chat Spec 2 · Reliable Replies](https://github.com/Rajnish-J/Task-Tracker/issues/399) · #399 · ✅ Closed

Spec document: [`spec/chat/spec 2 - reliable-replies.md`](spec/chat/spec%202%20-%20reliable-replies.md) · Branch: `feat/chat-replies` · Merged into `develop` in [#458](https://github.com/Rajnish-J/Task-Tracker/pull/458). Not yet recorded: a check with an installed Android build, and the 2-second sidebar limit in #425.

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#415](https://github.com/Rajnish-J/Task-Tracker/issues/415) | CHAT-TURN-01 · Turn table and message link | P0 | ✅ Closed |
| [#416](https://github.com/Rajnish-J/Task-Tracker/issues/416) | CHAT-TURN-02 · Save each step when it finishes | P0 | ✅ Closed |
| [#417](https://github.com/Rajnish-J/Task-Tracker/issues/417) | CHAT-TURN-03 · Save and show stopped and failed replies | P0 | ✅ Closed |
| [#418](https://github.com/Rajnish-J/Task-Tracker/issues/418) | CHAT-TURN-04 · Remember whether each action worked | P1 | ✅ Closed |
| [#419](https://github.com/Rajnish-J/Task-Tracker/issues/419) | CHAT-TURN-05 · Finish the reply when the page closes | P1 | ✅ Closed |
| [#420](https://github.com/Rajnish-J/Task-Tracker/issues/420) | CHAT-TURN-06 · The same message can never run twice | P1 | ✅ Closed |
| [#421](https://github.com/Rajnish-J/Task-Tracker/issues/421) | CHAT-CLIENT-01 · One stream reader and message updater | P0 | ✅ Closed |
| [#422](https://github.com/Rajnish-J/Task-Tracker/issues/422) | CHAT-CLIENT-02 · Show text and actions in the order they happened | P0 | ✅ Closed |
| [#423](https://github.com/Rajnish-J/Task-Tracker/issues/423) | CHAT-CLIENT-03 · One chat store for the page and the widget | P0 | ✅ Closed |
| [#424](https://github.com/Rajnish-J/Task-Tracker/issues/424) | CHAT-CLIENT-04 · Notice a dropped connection and offer Retry | P0 | ✅ Closed |
| [#425](https://github.com/Rajnish-J/Task-Tracker/issues/425) | CHAT-CLIENT-05 · Refresh boards after Stop and errors | P1 | ✅ Closed |

### [Chat Spec 3 · Assistant Tools & Safe Deletes](https://github.com/Rajnish-J/Task-Tracker/issues/401) · #401 · ⬜ Open

Spec document: [`spec/chat/spec 3 - assistant-tools.md`](spec/chat/spec%203%20-%20assistant-tools.md) · Branch: `feat/chat-tools` · Merged into `develop` in [#460](https://github.com/Rajnish-J/Task-Tracker/pull/460). Later: a check with an installed Android build.

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#426](https://github.com/Rajnish-J/Task-Tracker/issues/426) | CHAT-TOOL-01 · Stop guessing tools from the last message | P0 | ✅ Closed |
| [#427](https://github.com/Rajnish-J/Task-Tracker/issues/427) | CHAT-TOOL-02 · Turning off all tools means no tools | P0 | ✅ Closed |
| [#428](https://github.com/Rajnish-J/Task-Tracker/issues/428) | CHAT-TOOL-03 · Refuse impossible dates | P1 | ✅ Closed |
| [#429](https://github.com/Rajnish-J/Task-Tracker/issues/429) | CHAT-TOOL-04 · Clear a field only when asked | P1 | ✅ Closed |
| [#430](https://github.com/Rajnish-J/Task-Tracker/issues/430) | CHAT-TOOL-05 · Find tasks across all boards | P0 | ✅ Closed |
| [#431](https://github.com/Rajnish-J/Task-Tracker/issues/431) | CHAT-TOOL-06 · Shorter descriptions and fewer tools | P1 | ✅ Closed |
| [#432](https://github.com/Rajnish-J/Task-Tracker/issues/432) | CHAT-TOOL-07 · Prompt order, today’s date and time zone | P1 | ✅ Closed |
| [#433](https://github.com/Rajnish-J/Task-Tracker/issues/433) | CHAT-TOOL-08 · Phrase set to measure the assistant | P1 | ✅ Closed |
| [#434](https://github.com/Rajnish-J/Task-Tracker/issues/434) | CHAT-SAFE-01 · The server waits for approval before deleting | P0 | ✅ Closed |
| [#435](https://github.com/Rajnish-J/Task-Tracker/issues/435) | CHAT-SAFE-02 · Delete and Cancel card on the web | P0 | ✅ Closed |
| [#436](https://github.com/Rajnish-J/Task-Tracker/issues/436) | CHAT-SAFE-03 · Approvals on Android, and older apps | P1 | ✅ Closed |
| [#437](https://github.com/Rajnish-J/Task-Tracker/issues/437) | CHAT-SAFE-04 · Open approvals after a refresh | P1 | ✅ Closed |

### [Chat Spec 4 · Speed & AI Limits](https://github.com/Rajnish-J/Task-Tracker/issues/403) · #403 · ⬜ Open

Spec document: [`spec/chat/spec 4 - speed-and-limits.md`](spec/chat/spec%204%20-%20speed-and-limits.md) · Branch: `feat/chat-speed` · Merged into `develop` in [#460](https://github.com/Rajnish-J/Task-Tracker/pull/460). #441 is built but switched off (`DB_ONE_TRIP`). Later: a day of live timings (#438), a comparison with the provider’s dashboard (#444), and switching #441 on.

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#438](https://github.com/Rajnish-J/Task-Tracker/issues/438) | CHAT-SPEED-01 · Record where the time goes | P0 | ⬜ Open |
| [#439](https://github.com/Rajnish-J/Task-Tracker/issues/439) | CHAT-SPEED-02 · Fewer and grouped queries per message | P1 | ✅ Closed |
| [#440](https://github.com/Rajnish-J/Task-Tracker/issues/440) | CHAT-SPEED-03 · Add checklist items in one go | P1 | ✅ Closed |
| [#441](https://github.com/Rajnish-J/Task-Tracker/issues/441) | CHAT-SPEED-04 · One database trip per query, app-wide | P1 | ⬜ Open |
| [#442](https://github.com/Rajnish-J/Task-Tracker/issues/442) | CHAT-LIMIT-01 · Remove the Compound model | P0 | ✅ Closed |
| [#443](https://github.com/Rajnish-J/Task-Tracker/issues/443) | CHAT-LIMIT-02 · Show when the AI is busy | P0 | ✅ Closed |
| [#444](https://github.com/Rajnish-J/Task-Tracker/issues/444) | CHAT-LIMIT-03 · Record tokens for each reply | P1 | ⬜ Open |
| [#445](https://github.com/Rajnish-J/Task-Tracker/issues/445) | CHAT-LIMIT-04 · Fair use per user | P1 | ✅ Closed |
| [#446](https://github.com/Rajnish-J/Task-Tracker/issues/446) | CHAT-LIMIT-05 · Backup model | P1 | ✅ Closed |

### [Chat Spec 5 · Chat Interface](https://github.com/Rajnish-J/Task-Tracker/issues/405) · #405 · ⬜ Open

Spec document: [`spec/chat/spec 5 - chat-interface.md`](spec/chat/spec%205%20-%20chat-interface.md) · Branch: `feat/chat-interface` · Merged into `develop` in [#460](https://github.com/Rajnish-J/Task-Tracker/pull/460).

| # | Sub-issue | Priority | Status |
| - | --- | --- | --- |
| [#447](https://github.com/Rajnish-J/Task-Tracker/issues/447) | CHAT-UI-01 · Actions in plain words | P0 | ✅ Closed |
| [#448](https://github.com/Rajnish-J/Task-Tracker/issues/448) | CHAT-UI-02 · Task cards in replies | P1 | ✅ Closed |
| [#449](https://github.com/Rajnish-J/Task-Tracker/issues/449) | CHAT-UI-03 · Complete formatting | P1 | ✅ Closed |
| [#450](https://github.com/Rajnish-J/Task-Tracker/issues/450) | CHAT-UI-04 · Phone and widget layout | P0 | ✅ Closed |
| [#451](https://github.com/Rajnish-J/Task-Tracker/issues/451) | CHAT-UI-05 · Keyboard, touch and screen readers | P1 | ✅ Closed |
| [#452](https://github.com/Rajnish-J/Task-Tracker/issues/452) | CHAT-UI-06 · Use the shared ScrollArea | P1 | ✅ Closed |
| [#453](https://github.com/Rajnish-J/Task-Tracker/issues/453) | CHAT-UI-07 · Copy and Retry on replies | P1 | ✅ Closed |

### Chat Spec 10 · Health and Finance in the chat · no issue yet

Spec document: [`spec/chat/spec 10 - health-and-finance.md`](spec/chat/spec%2010%20-%20health-and-finance.md) · Branch: `feat/chat-trackers` · Not merged.

- [ ] Apply migration `0023_chat_approval_args.sql` (`npm run db:chat-approval-args`) to production **before** releasing the code.
- [ ] Run the browser tests and `npm run chat:eval`.
- [ ] Check by hand at desktop and phone widths.
- [ ] Android: health and finance chat screens.

## Android App

**Labels.** Every spec issue and sub-issue gets `android-app`, plus `priority: P0` (needed for v1) or `priority: P1` (can follow). The wayfinder map and its tickets carry only `wayfinder:*` labels. Posted 2026-12-17: map #229, specs #252–#266, sub-issues #267–#368 (nothing was built yet, so none are closed). Ids such as `AND-API-01` will be the start of each sub-issue's title.

**Branches.** `feat/android-app` (from `main`) is the base. Each spec is built on its own branch from `feat/android-app` and merged back by PR. Once all fifteen are in, one PR takes `feat/android-app` to `main`.

**Build order:**
1. Spec 1.
2. Spec 2, then Spec 3.
3. Specs 4–6.
4. Spec 8, then Spec 9.
5. Specs 10–14, in any order.
6. Spec 15.

Spec 7 can start once Spec 1 is merged, alongside steps 2 and 3.

| Spec | Branch | Sub-issues |
| --- | --- | --- |
| 1 · Mobile API Foundation | `feat/android-api-foundation` | 6 |
| 2 · Data Encryption at Rest | `feat/data-encryption` | 9 |
| 3 · Access Control: Row-Level Security & Sessions | `feat/access-control` | 6 |
| 4 · Task Tracker API | `feat/android-tasks-api` | 8 |
| 5 · Health API | `feat/android-health-api` | 8 |
| 6 · Finance API | `feat/android-finance-api` | 8 |
| 7 · Expo App Foundation | `feat/android-app-foundation` | 7 |
| 8 · Sign-in & App Shell | `feat/android-auth-and-shell` | 8 |
| 9 · Mobile UI Kit | `feat/android-ui-kit` | 6 |
| 10 · Tasks Screens | `feat/android-tasks-screens` | 7 |
| 11 · Health Screens | `feat/android-health-screens` | 7 |
| 12 · Finance Screens | `feat/android-finance-screens` | 9 |
| 13 · AI Chat | `feat/android-chat` | 3 |
| 14 · Local Reminders | `feat/android-reminders` | 5 |
| 15 · Release & Quality | `feat/android-release-and-quality` | 5 |

**Still open:** checked on 2026-12-24. The other sub-issues are merged and closed.

- [ ] AND-SEC-08 ([#280](https://github.com/Rajnish-J/Task-Tracker/issues/280)): the plaintext columns still exist beside all 27 encrypted ones in the development database.
- [ ] AND-ACL-01, 03 and 04 ([#282](https://github.com/Rajnish-J/Task-Tracker/issues/282), [#284](https://github.com/Rajnish-J/Task-Tracker/issues/284), [#285](https://github.com/Rajnish-J/Task-Tracker/issues/285)): row-level security is not switched on in the development database.
- [ ] AND-REL-02 and 03 ([#365](https://github.com/Rajnish-J/Task-Tracker/issues/365), [#366](https://github.com/Rajnish-J/Task-Tracker/issues/366)): no APK is published, and the release steps have not been tried.
- [ ] AND-REL-04 ([#367](https://github.com/Rajnish-J/Task-Tracker/issues/367)): the device tests in `mobile/docs/qa-matrix.md` are recorded as not run.

### Android App: wayfinder map · not on GitHub yet

When posted, this becomes one issue labelled `wayfinder:map`. Each ticket below becomes a child issue with its `wayfinder:<type>` label. The decided ones are closed, with their resolution as a comment.

**Destination.** An approved Android spec set (this section), ready to post as GitHub issues. Any frontier sub-issue can then be built on its own branch from `feat/android-app` without asking a product question. The app is a full Android client for all three trackers: a new frontend on the existing backend and database, with users' sensitive data encrypted at rest.

**Notes:**

- **Domain:** an Expo app in `mobile/` that talks to the existing Next.js app on Vercel through a new `/api/v1`. The web keeps its server actions, and both call the same `*Core` functions and queries.
- **Skills to consult:**
  - grilling and domain-modeling for decision tickets;
  - `frontend-design` for screens;
  - `dataviz` for charts, KPI tiles and meters.
- **Standing preferences:**
  - Don't commit or post issues until asked.
  - Amounts are paise, and dates are local calendar dates. "Today" comes from the user's timezone.
  - On the web, every scroll region uses `components/ui/scroll-area.tsx`. The app uses React Native's `ScrollView` and `FlashList`.
- **Limits to keep in mind:**
  - AI chat content still goes to Groq to be answered. Encryption at rest doesn't change that.
  - The app's offline cache sits in Android's app-private storage, unencrypted (see "Extra protections"), and is wiped on sign-out.

**Decisions so far** (made while charting, 2026-12-17):

| Ticket | Kind | Question | Resolution |
| --- | --- | --- | --- |
| App technology | grilling | Which technology for the Android frontend? | Expo (React Native, TypeScript, Expo Router), in `mobile/` in this repo. It shares the pure Zod schemas and helpers in `lib/` |
| Same backend | grilling | How does the app reach the backend? | The Next app stays the only backend and database. A new `/api/v1` JSON API wraps the existing cores; the web keeps its server actions |
| Offline | grilling | Must the app work offline? | Writes need a connection. Reads are cached on the device, so viewed screens stay readable offline. No offline writes |
| v1 scope | grilling | Which heavier web features are in v1? | Full parity: teams, AI chat, finance Excel import and export, and the task timeline are all in |
| Notifications | grilling | Push notifications? | Local, on-device reminders only. No server push |
| Release channel | grilling | How is the app installed? | An APK built by EAS and sideloaded from an install link. No Play Store |
| Look | grilling | How should the app look? | Mirror the web: its colour tokens, light and dark themes, module accents (indigo tasks, emerald health, amber finance) and lucide icons, with bottom tabs on phones |
| Date and time input | grilling | How are dates and times picked? | Android's system pickers only, never a custom JS picker. The web pickers are fixed for touch (see [Mobile date & time pickers](#mobile-date--time-pickers)) |
| Protecting user data | grilling | Hash the data, encrypt it, or only restrict access? | Encrypt: per-user, server-side envelope encryption. AES-256-GCM, with one key per user and per team, wrapped by a master key kept outside the database. Hashed data can't be shown back, and end-to-end encryption would break server totals, reports, chat, import and export |
| What is encrypted | grilling | Which data is encrypted? | Finance amounts and balances, finance text, health personal data, task titles and descriptions, story tasks, and chat messages and titles |
| Extra protections | grilling | Which extra protections? | Postgres row-level security, and an active-sessions list with revoke. No app lock, and no encrypted on-device cache |
| Security order | grilling | When is the security work built? | Right after the API foundation and before the module APIs, so those APIs wrap code that already encrypts |

#### Open: the frontier

All ten are open and unclaimed, and all but the last are unblocked. Each has a recommended default that the specs below follow, so no sub-issue waits on wording.

| Ticket | Type | Blocked by | Blocks |
| --- | --- | --- | --- |
| Better Auth sign-in from the Expo app | research | — | AND-API-01, AND-SHELL-01, AND-SHELL-02 |
| Sharing `lib/` code with the Expo app | research | — | AND-API-04, AND-APP-02 |
| Master key storage: Vercel env or cloud KMS | research | — | AND-SEC-01, AND-SEC-07 |
| Row-level security with Neon serverless and Drizzle | research | — | AND-ACL-01 |
| React Native charts library | research | — | AND-UI-05 |
| Streaming chat on React Native | research | — | AND-CHAT-02 |
| API versioning for sideloaded APKs | grilling | — | AND-API-03, AND-APP-07, AND-REL-03 |
| Reminder set for v1 | grilling | — | AND-REM-02 to AND-REM-05 |
| Android look and feel | prototype (HITL) | — | AND-SHELL-03, AND-TASK-03, AND-HEALTH-02, AND-FIN-02 |
| Google OAuth client and EAS project | task (HITL) | Better Auth sign-in from the Expo app | AND-SHELL-02, AND-REL-01, AND-REL-02 |

##### Better Auth sign-in from the Expo app

- **Label:** `wayfinder:research` (AFK).
- **Question:** How does the Expo app sign in to the existing better-auth server? Today `lib/auth.ts` has email/password and Google, with no plugins.
  - Compare the `@better-auth/expo` server plugin plus `expoClient` with the `bearer()` plugin.
  - Cover: token storage (SecureStore); Google sign-in through the system browser and the `tasktracker://` scheme; session refresh; `trustedOrigins`.
  - Work out what `proxy.ts` and the session helpers need so a request with a token resolves the same user as a cookie. The helpers are `lib/auth-session.ts`, `lib/finance/session.ts`, `lib/health/session.ts` and `lib/space.ts`.
- **Recommended default:** `@better-auth/expo` on the server and `expoClient` with SecureStore in the app. Google signs in through the system browser and the app scheme.

##### Sharing `lib/` code with the Expo app

- **Label:** `wayfinder:research` (AFK).
- **Question:** How does `mobile/` import the pure modules in `lib/` without pulling in `db`, `next/*` or Node-only code? Those modules are the Zod schemas in `lib/finance/schemas.ts` and `lib/health/validation.ts`, plus money, dates and constants.
  - Options: Metro `watchFolders` with TS paths, an npm workspace package, or copies.
  - Constraints: the root has both `package-lock.json` and `bun.lock`; the root `tsconfig.json` includes `**/*.ts`; some `lib/` files import the database.
- **Recommended default:** Metro `watchFolders`, an allowlist barrel (`mobile/src/shared.ts`), and a lint rule that fails on `db` or `next/*` imports.

##### Master key storage: Vercel env or cloud KMS

- **Label:** `wayfinder:research` (AFK).
- **Question:** Where does the master key live, and how is it rotated? It wraps every user's and team's data key.
  - Option 1: versioned keys in Vercel env vars: `DATA_ENCRYPTION_KEYS`, a JSON map of version to base64 key, plus `DATA_ENCRYPTION_KEY_CURRENT`.
  - Option 2: a cloud KMS (AWS KMS or Google Cloud KMS).
  - Compare: cost; latency per unwrap (cacheable per request); blast radius if the Vercel env leaks; rotation; local development and CI.
- **Recommended default:** versioned keys in Vercel env, separate per environment. A KMS stays a later upgrade behind the same `unwrapKey` function.

##### Row-level security with Neon serverless and Drizzle

- **Label:** `wayfinder:research` (AFK).
- **Question:** Can every request run its queries under a per-request user context that Postgres row-level security reads, with the current driver? `lib/db/index.ts` uses the `@neondatabase/serverless` Pool over WebSockets with `poolQueryViaFetch` and `drizzle-orm/neon-serverless`. Check:
  - transaction-scoped `set_config('app.user_id', …, true)`;
  - the cost of wrapping each request in a transaction;
  - a Neon role without `BYPASSRLS` that doesn't own the tables;
  - `FORCE ROW LEVEL SECURITY`;
  - how better-auth's own tables and the migration scripts connect.
- **Recommended default:**
  - a non-owner app role for `DATABASE_URL`;
  - `DATABASE_URL_ADMIN` for migrations and auth;
  - `FORCE ROW LEVEL SECURITY`;
  - a `withUserDb(uid, fn)` transaction that sets the user first.

##### React Native charts library

- **Label:** `wayfinder:research` (AFK).
- **Question:** Which chart library draws the web's charts on Android? The charts are:
  - area (calories);
  - bars (income vs expense);
  - lines (balance, weight);
  - donut (macros);
  - progress ring (hydration);
  - sparkline (accounts).

  Compare victory-native (Skia), react-native-gifted-charts and others on Expo support, the New Architecture, dark mode, touch tooltips, accessibility and bundle size.
- **Recommended default:** victory-native.

##### Streaming chat on React Native

- **Label:** `wayfinder:research` (AFK).
- **Question:** How does the app consume the existing SSE chat stream? The stream comes from `app/api/chat/route.ts`, with events `meta`, `selection`, `text`, `tool`, `error` and `done`. Compare `expo/fetch` streaming, `react-native-sse` and XHR progress on Android support, cancelling, background and foreground, and reconnecting.
- **Recommended default:** `expo/fetch` with a ReadableStream reader.

##### API versioning for sideloaded APKs

- **Label:** `wayfinder:grilling`.
- **Question:** Sideloaded APKs don't update themselves, so old app versions keep calling the API. How do API changes stay safe? Candidates: additive-only changes under `/api/v1`, a `/api/v2` for breaking changes, and a minimum app version the server can raise.
- **Recommended default:** `/api/v1` with additive changes only. `GET /api/v1/meta` returns `apiVersion` and `minAppVersion`. An app older than `minAppVersion` shows an Update screen that links the latest APK.

##### Reminder set for v1

- **Label:** `wayfinder:grilling`.
- **Question:** Which local reminders ship, at what times, and with what defaults? The candidates are task due dates, recurring payments due, drinking water and a daily log nudge. Should there be quiet hours? Are reminders on by default or opt-in?
- **Recommended default:**
  - task due: 09:00 on the due day, on;
  - recurring payment due: 09:00 on its day, on;
  - water: every 2 hours from 09:00 to 21:00, off (opt-in);
  - no daily nudge.
- **Decided (Spec 14):**
  - task due: 09:00 on the due day, on. Personal and every team space (tasks have no assignee);
  - recurring payment due: 09:00 on its day, on;
  - water: every 2 hours from 09:00 to 21:00, off (opt-in);
  - no daily nudge;
  - quiet hours: off by default, 22:00 to 07:00 when turned on.

##### Android look and feel

- **Label:** `wayfinder:prototype` (HITL).
- **Question:** How do the three trackers sit in one phone app?
  - Where does the module switcher go?
  - Which bottom tabs does each module get?
  - Where does Add live?
  - How does the task board work on a narrow screen: a column pager, a list, or drag?

  Produce a clickable prototype of the shell, the task board, the health dashboard and the finance overview, in light and dark, and link it from this ticket.
- **Recommended default:**
  - per-module bottom tabs: four, plus More;
  - the module switcher in the header's profile menu;
  - an Add floating button;
  - the board as a swipeable column pager, with a "Move to" sheet.

##### Google OAuth client and EAS project

- **Label:** `wayfinder:task` (HITL). It is blocked by "Better Auth sign-in from the Expo app".
- **Checklist for the human:**
  - [ ] Create an Expo account and an EAS project for `mobile/`.
  - [ ] Confirm the package id (default `com.rajnishj.tasktracker`) and the app name (default "Task Tracker").
  - [ ] Get the signing SHA-1 from EAS, and create an Android OAuth client in Google Cloud for that package.
  - [ ] Add the app's redirect (`tasktracker://`) to better-auth's trusted origins (AND-API-01), and record where each secret lives.

#### Not yet specified

- Performance on low-end phones: list sizes, payload sizes and startup time. Revisit after the first screens ship.
- Size and eviction rules for the offline cache.
- Crash and error reporting in the app: none, or Sentry.
- Tablet and foldable layouts.
- What to do if decrypt-and-sum (AND-SEC-03) gets slow past about 50k transactions, for example encrypted monthly snapshots.
- Search over encrypted text beyond decrypt-then-filter, for example blind-index tokens.

#### Out of scope

- iOS. Expo could build it, but this effort is Android only.
- Offline writes and sync (see "Offline").
- Server push (see "Notifications").
- A Google Play listing (see "Release channel").
- Health Connect or Google Fit sync. A native app makes Health Connect possible, so it's a good next effort.
- Home-screen widgets, app shortcuts and Wear OS.
- A web PWA.
- End-to-end encryption (see "Protecting user data").
- An Android app lock, and encrypting the on-device cache (see "Extra protections").
- Encrypting category, project, section and column names, the food catalog, or nutrition, water and activity numbers (see "What is encrypted").

### Android Spec 1 · Mobile API Foundation · [#252](https://github.com/Rajnish-J/Task-Tracker/issues/252) · ✅ Closed

**Branch:** `feat/android-api-foundation` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the backend accepts the app, with token sign-in, a versioned JSON API with one response shape, and CI that runs on this branch.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#267](https://github.com/Rajnish-J/Task-Tracker/issues/267) | AND-API-01 · Token sign-in for native clients | P0 | Better Auth sign-in from the Expo app | ✅ |
| [#268](https://github.com/Rajnish-J/Task-Tracker/issues/268) | AND-API-02 · API auth in `proxy.ts` and the route helpers | P0 | AND-API-01 | ✅ |
| [#269](https://github.com/Rajnish-J/Task-Tracker/issues/269) | AND-API-03 · `/api/v1` route kit | P0 | API versioning for sideloaded APKs | ✅ |
| [#270](https://github.com/Rajnish-J/Task-Tracker/issues/270) | AND-API-04 · Client-safe contracts | P0 | Sharing `lib/` code with the Expo app | ✅ |
| [#271](https://github.com/Rajnish-J/Task-Tracker/issues/271) | AND-API-05 · Repo and CI wiring | P0 | — | ✅ |
| [#272](https://github.com/Rajnish-J/Task-Tracker/issues/272) | AND-API-06 · Route kit tests | P0 | AND-API-03 | ✅ |

**Details:**

- **AND-API-01**
  - **Scope:** add the chosen better-auth plugin and the app scheme's `trustedOrigins` to `lib/auth.ts`. The session helpers resolve a user from `Authorization: Bearer` the same way as from the cookie.
  - **Done when:** signing in from a test client returns a token, and with that token `/api/v1/me` returns the same user as the web cookie. A revoked or expired token gets 401.
- **AND-API-02**
  - **Scope:**
    - `proxy.ts` lets `/api/v1/*`, `/api/chat*` and `/api/health/foods/search` through without the cookie redirect;
    - a `getApiUser(request)` helper returns the user or a JSON 401;
    - the existing chat and food-search routes accept the token.
  - **Done when:** no API path ever redirects to `/login`, and the web's cookie flow is unchanged.
- **AND-API-03**
  - **Scope:** `lib/api/` with a handler wrapper that does:
    - auth;
    - Zod parsing of the query and body;
    - one envelope, the same shape the server actions return: `{ ok: true, data }` or `{ ok: false, code, message, fieldErrors }`;
    - mapping of `MutationError`, finance and health errors to status codes;
    - `X-Timezone` to "today", in place of the `health-tz` cookie read by `lib/health/today.ts` and `lib/finance/today.ts`;
    - request size limits.

    Also `GET /api/v1/meta` (`apiVersion`, `minAppVersion`) and `GET /api/v1/me`.
  - **Done when:** each later endpoint is a few lines on top of the kit, and its error codes and messages match the web.
- **AND-API-04**
  - **Scope:** move the task and team Zod schemas out of `lib/db/mutations.ts` and `lib/db/team-mutations.ts` into pure files, and add API response types under `lib/api/contracts/`. None of them imports `db` or `next/*`.
  - **Done when:** the web still builds, and the contracts import cleanly into a plain TypeScript project.
- **AND-API-05**
  - **Scope:** exclude `mobile/` from the root `tsconfig.json`, `eslint.config.mjs` and `vitest.config.ts`, and add `feat/android-app` to the pull-request branches in `.github/workflows/ci.yml`.
  - **Done when:** CI runs on PRs into `feat/android-app`, and a file in `mobile/` can't break the web build.
- **AND-API-06**
  - **Scope:** Vitest tests for the kit:
    - a missing or bad token gets 401;
    - the envelope shape;
    - the error mapping;
    - timezone parsing;
    - `/meta`.
  - **Done when:** the tests run in `npm test` and in CI.

### Android Spec 2 · Data Encryption at Rest · [#253](https://github.com/Rajnish-J/Task-Tracker/issues/253) · ⬜ Open

**Branch:** `feat/data-encryption` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** sensitive data is stored encrypted under a key per user (or per team).
- A database dump, a backup or the Neon console shows only ciphertext.
- The server decrypts only for the owner, after the access check.
- Every feature keeps working.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#273](https://github.com/Rajnish-J/Task-Tracker/issues/273) | AND-SEC-01 · Crypto core and key hierarchy | P0 | Master key storage: Vercel env or cloud KMS | ✅ |
| [#274](https://github.com/Rajnish-J/Task-Tracker/issues/274) | AND-SEC-02 · Encrypted columns and migration pattern | P0 | AND-SEC-01 | ✅ |
| [#275](https://github.com/Rajnish-J/Task-Tracker/issues/275) | AND-SEC-03 · Encrypt finance amounts and balances | P0 | AND-SEC-02 | ✅ |
| [#276](https://github.com/Rajnish-J/Task-Tracker/issues/276) | AND-SEC-04 · Encrypt finance text | P0 | AND-SEC-02 | ✅ |
| [#277](https://github.com/Rajnish-J/Task-Tracker/issues/277) | AND-SEC-05 · Encrypt health personal data | P0 | AND-SEC-02 | ✅ |
| [#278](https://github.com/Rajnish-J/Task-Tracker/issues/278) | AND-SEC-06 · Encrypt tasks and chat | P0 | AND-SEC-02 | ✅ |
| [#279](https://github.com/Rajnish-J/Task-Tracker/issues/279) | AND-SEC-07 · Key lifecycle: crypto-shred and rotation | P0 | AND-SEC-01 | ✅ |
| [#280](https://github.com/Rajnish-J/Task-Tracker/issues/280) | AND-SEC-08 · Cutover and plaintext cleanup (HITL) | P0 | AND-SEC-03, AND-SEC-04, AND-SEC-05, AND-SEC-06 | 🟡 prepared, not applied |
| [#281](https://github.com/Rajnish-J/Task-Tracker/issues/281) | AND-SEC-09 · Security tests | P0 | AND-SEC-01 | ✅ |

**Details:**

- **AND-SEC-01**
  - **Scope:** `lib/security/crypto.ts`, with:
    - AES-256-GCM (Node `crypto`) and a random 96-bit IV;
    - a versioned envelope with the `enc1:` prefix;
    - AAD = owner id + `table.column`, so ciphertext can't be moved to another owner or column.

    A new `DataKey` table holds one random data key per owner, wrapped by the master key. Its columns are ownerType (`user` or `team`), ownerId, wrappedKey, kekVersion and createdAt. A key is created on the owner's first write and cached per request. Helpers: `encryptField`, `decryptField`, `encryptNumber`, `decryptNumber`, and `blindIndex` (HMAC-SHA256 with a per-owner key, for equality lookups).
  - **Done when:** plaintext and keys are never logged, and a wrong owner or edited ciphertext fails to decrypt.
- **AND-SEC-02**
  - **Scope:**
    - Migration `drizzle/0014_*` adds an encrypted text column next to each protected column, plus a blind-index column where a lookup needs one.
    - The cores write both columns. Reads prefer the encrypted value and fall back to plaintext.
    - `npm run db:encrypt:backfill` encrypts existing rows in resumable batches, per owner.
    - `npm run db:encrypt:verify` checks that every row round-trips to its plaintext.
  - **Done when:** both scripts are idempotent and have run on each database.
- **AND-SEC-03**
  - **Scope:** transaction amounts, account opening balances, budgets and recurring rule amounts.
    - The SQL `SUM`s in `lib/finance/ledger-queries.ts`, `budget-queries.ts`, `report-queries.ts`, `transaction-queries.ts` and `category-queries.ts` become app-side totals. These feed the existing pure builders, such as `lib/finance/ledger.ts`.
    - The database's amount checks move into `lib/finance/rules.ts`.
    - Possible-duplicate detection and recurring suggestions compare decrypted amounts in memory.
  - **Done when:** every `npm run db:finance:*` check passes with unchanged results, and the Overview renders in ≤ 300 ms of server time with 20,000 transactions.
- **AND-SEC-04**
  - **Scope:** transaction and recurring rule descriptions, account names, import batch file names and stored row errors.
    - Account-name uniqueness moves to a blind index of the normalised name.
    - The import fingerprint becomes a per-user HMAC, because a plain sha256 of a date and an amount can be guessed.
    - Transaction search decrypts the user's filtered rows and matches in memory.
    - The Excel and CSV exports decrypt for the owner.
  - **Done when:** search, duplicate-name errors, re-import detection and exports all behave as before.
- **AND-SEC-05**
  - **Scope:**
    - on the health profile: date of birth, height, current weight and target weight;
    - on body metrics: weight, body fat, waist, chest and hip;
    - the notes on meals, activities and weigh-ins.

    Weight charts and trends are computed after decrypting. The target calculation reads decrypted values, and the health export decrypts.
  - **Done when:** onboarding, targets, the weight page and the dashboard show the same numbers as before.
- **AND-SEC-06**
  - **Scope:** task titles and descriptions, story task titles, chat messages and conversation titles.
    - Team-owned rows use the team's key; personal rows use the user's.
    - The AI tools (`lib/ai/tools.ts`), the timeline and any title search or sort decrypt only after the existing space and permission checks.
  - **Done when:** boards, the timeline, chat history and the AI tools behave as before, in personal and team spaces.
- **AND-SEC-07**
  - **Scope:**
    - Deleting an account deletes its `DataKey`, and deleting a team deletes the team's. Any copy of those rows, backups included, can then never be decrypted.
    - `npm run db:keys:rotate` re-wraps every data key under a new master-key version, without touching the data.
    - A runbook covers setting the keys in Vercel (production and preview) and in `.env` for development.
  - **Done when:** rotation leaves every row readable, and a deleted user's ciphertext fails to decrypt.
- **AND-SEC-08** (HITL)
  - **Scope:** on each database, once `db:encrypt:verify` passes, a migration drops the plaintext columns and the reads lose their fallback. Neon's point-in-time history and any older branches still hold plaintext until their retention passes, so:
    - shorten the history window or wait it out;
    - delete stale branches;
    - record the date here.
  - **Done when:** no plaintext copy of a protected column can be reached, and the date is recorded.
- **AND-SEC-09**
  - **Scope:**
    - unit tests for the crypto core: round trip, tampering, wrong owner, wrong column, key rotation and blind index, at ≥ 95% line coverage in the gate;
    - `npm run db:security:verify` scans every protected column and fails on any value without the `enc1:` prefix;
    - a benchmark for decrypting 20,000 transactions.
  - **Done when:** the tests run in CI, and the scan and benchmark run as scripts.

### Android Spec 3 · Access Control: Row-Level Security & Sessions · [#254](https://github.com/Rajnish-J/Task-Tracker/issues/254) · ⬜ Open

**Branch:** `feat/access-control` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the database itself refuses another user's rows, and each user can see and sign out the devices on their account.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#282](https://github.com/Rajnish-J/Task-Tracker/issues/282) | AND-ACL-01 · App database role and per-request user | P0 | Row-level security with Neon serverless and Drizzle | ✅ |
| [#283](https://github.com/Rajnish-J/Task-Tracker/issues/283) | AND-ACL-02 · Route every query through the user context | P0 | AND-ACL-01 | ✅ |
| [#284](https://github.com/Rajnish-J/Task-Tracker/issues/284) | AND-ACL-03 · Row-level security policies | P0 | AND-ACL-02 | 🟡 code done, not applied |
| [#285](https://github.com/Rajnish-J/Task-Tracker/issues/285) | AND-ACL-04 · Cross-user tests | P0 | AND-ACL-03 | 🟡 code done, not applied |
| [#286](https://github.com/Rajnish-J/Task-Tracker/issues/286) | AND-ACL-05 · Active sessions backend | P0 | AND-API-03 | ✅ |
| [#287](https://github.com/Rajnish-J/Task-Tracker/issues/287) | AND-ACL-06 · Active sessions on the web | P1 | AND-ACL-05 | ✅ |

**To switch it on (HITL, per database):** run `scripts/sql/app-role.sql` as the owner, set `DATABASE_URL` to the new `tasktracker_app` role and `DATABASE_URL_ADMIN` to the owner, then `npm run db:rls` and `npm run db:security:rls`. Until then the app runs unchanged on the owner connection. Roll back with `npm run db:rls:down`.

**Details:**

- **AND-ACL-01**
  - **Scope:**
    - `DATABASE_URL` connects as a Postgres role for the app that doesn't own the tables and lacks `BYPASSRLS`;
    - an admin URL, `DATABASE_URL_ADMIN`, serves migrations, scripts and better-auth's tables;
    - a `withUserDb(uid, fn)` helper opens a transaction and sets `app.user_id` before running `fn`.
  - **Done when:** the web runs on the new role in development with no change in behaviour.
- **AND-ACL-02**
  - **Scope:** the task, team, health, finance, chat and preferences loaders and cores, and the auto-recurring run, all run inside `withUserDb`.
  - **Done when:** no query on a protected table runs outside it, enforced by a check in the tests.
- **AND-ACL-03**
  - **Scope:** `ENABLE` and `FORCE ROW LEVEL SECURITY` on every user-owned table:
    - personal, finance and health tables are owner-only;
    - team rows are readable by team members, through `teamMembers`;
    - the food catalog's global rows are readable by everyone, and custom foods are owner-only;
    - `DataKey` rows are readable by their owner, and team keys by the team's members.
  - **Done when:** the policies ship in a migration with a down path.
- **AND-ACL-04**
  - **Scope:** `npm run db:security:rls` creates two users. Table by table, it checks that ids belonging to one user return nothing to the other, and that the other's writes to them fail, inside and outside teams.
  - **Done when:** it passes on the dev database.
- **AND-ACL-05**
  - **Scope:** better-auth's `listSessions`, `revokeSession` and `revokeOtherSessions`, exposed two ways:
    - as server actions;
    - as `GET /api/v1/sessions`, `DELETE /api/v1/sessions/:id` and `POST /api/v1/sessions/revoke-others`.

    Each session shows a device label from its user agent, marks "this device", and shows when it was last active.
  - **Done when:** revoking a session signs that device out on its next request.
- **AND-ACL-06**
  - **Scope:** a Security tab in the shared settings (`components/settings/`) lists sessions, with Revoke and "Sign out other devices" behind a confirm.
  - **Done when:** it works in all three trackers' settings, at desktop and phone widths.

### Android Spec 4 · Task Tracker API · [#255](https://github.com/Rajnish-J/Task-Tracker/issues/255) · ✅ Closed

**Branch:** `feat/android-tasks-api` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** everything the Task Tracker does can be reached through `/api/v1`, in personal and team spaces.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#288](https://github.com/Rajnish-J/Task-Tracker/issues/288) | AND-TAPI-01 · Loaders with an explicit user and space | P0 | AND-API-03 | ✅ |
| [#289](https://github.com/Rajnish-J/Task-Tracker/issues/289) | AND-TAPI-02 · Read endpoints | P0 | AND-TAPI-01 | ✅ |
| [#290](https://github.com/Rajnish-J/Task-Tracker/issues/290) | AND-TAPI-03 · Write endpoints | P0 | AND-TAPI-01 | ✅ |
| [#291](https://github.com/Rajnish-J/Task-Tracker/issues/291) | AND-TAPI-04 · Timeline endpoint | P1 | AND-TAPI-01 | ✅ |
| [#292](https://github.com/Rajnish-J/Task-Tracker/issues/292) | AND-TAPI-05 · Teams, invites, permissions and notifications | P0 | AND-TAPI-01 | ✅ |
| [#293](https://github.com/Rajnish-J/Task-Tracker/issues/293) | AND-TAPI-06 · Preferences | P0 | AND-API-03 | ✅ |
| [#294](https://github.com/Rajnish-J/Task-Tracker/issues/294) | AND-TAPI-07 · Chat on the token | P0 | AND-API-02 | ✅ |
| [#295](https://github.com/Rajnish-J/Task-Tracker/issues/295) | AND-TAPI-08 · Permission tests | P0 | AND-TAPI-03 | ✅ |

**Notes:** all `/api/v1` task routes take an optional `teamId` query (absent means the personal space). Chat needed no code change: its routes already read the bearer token (AND-API-01), and AND-TAPI-07 pins that with tests. `GET /api/v1/users/search?q=&teamId=` finds people to invite (shared with the web via `searchUsers` in `lib/team-data.ts`).

**Details:**

- **AND-TAPI-01**
  - **Scope:** the loaders in `lib/data.ts` and `lib/team-data.ts` take `{ uid, teamId }` instead of reading the session through `getSpaceContext`. The web pages pass in the session's values.
  - **Done when:** the web behaves the same, and the API can call every loader.
- **AND-TAPI-02**
  - **Scope:** the sections tree, projects, the project board, the section board, task detail with story tasks, tags and dashboard data.
  - **Done when:** each returns what the matching web page shows, in personal and team spaces.
- **AND-TAPI-03**
  - **Scope:** create, update and delete for sections, projects, columns, tasks, story tasks and tags, plus move task and the batch story-task update. Each wraps its core in `lib/db/mutations.ts`.
  - **Done when:** the team permission rules in `lib/db/permissions.ts` apply as on the web.
- **AND-TAPI-04**
  - **Scope:** `getTimelineData` for a space and a date range.
  - **Done when:** it matches the web timeline.
- **AND-TAPI-05**
  - **Scope:**
    - teams: list, detail, create;
    - members: invite, respond, remove;
    - permissions: grant, revoke;
    - notifications: list, mark read, mark all read, unread count.
  - **Done when:** each matches its server action in `app/team-actions.ts` and `app/team-permission-actions.ts`.
- **AND-TAPI-06**
  - **Scope:** `GET` and `PATCH /api/v1/preferences`, through `mergePreferences` (`lib/preferences-store.ts`) and `preferencesPatchSchema` (`lib/preferences.ts`).
  - **Done when:** a change made in the app shows on the web, and the other way round.
- **AND-TAPI-07**
  - **Scope:** `/api/chat`, `/api/chat/status` and `/api/chat/conversations*` accept the app's token, with unchanged shapes.
  - **Done when:** a token client can stream a reply, and list, rename and delete conversations.
- **AND-TAPI-08**
  - **Scope:** tests that:
    - another user's ids answer "not found";
    - a team member without a permission gets "forbidden";
    - personal-only tools refuse team spaces.
  - **Done when:** they run in `npm test`.

### Android Spec 5 · Health API · [#256](https://github.com/Rajnish-J/Task-Tracker/issues/256) · ✅ Closed

**Branch:** `feat/android-health-api` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** everything the Health Tracker does can be reached through `/api/v1`.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#296](https://github.com/Rajnish-J/Task-Tracker/issues/296) | AND-HAPI-01 · Health queries that take a userId | P0 | AND-API-03 | ✅ |
| [#297](https://github.com/Rajnish-J/Task-Tracker/issues/297) | AND-HAPI-02 · Profile, onboarding, targets and settings | P0 | AND-HAPI-01 | ✅ |
| [#298](https://github.com/Rajnish-J/Task-Tracker/issues/298) | AND-HAPI-03 · Dashboard and range | P0 | AND-HAPI-01 | ✅ |
| [#299](https://github.com/Rajnish-J/Task-Tracker/issues/299) | AND-HAPI-04 · Nutrition | P0 | AND-HAPI-01 | ✅ |
| [#300](https://github.com/Rajnish-J/Task-Tracker/issues/300) | AND-HAPI-05 · Water, activity and weight | P0 | AND-HAPI-01 | ✅ |
| [#301](https://github.com/Rajnish-J/Task-Tracker/issues/301) | AND-HAPI-06 · Detail page data | P0 | AND-HAPI-01 | ✅ |
| [#302](https://github.com/Rajnish-J/Task-Tracker/issues/302) | AND-HAPI-07 · Food import and health export | P1 | AND-HAPI-01 | ✅ |
| [#303](https://github.com/Rajnish-J/Task-Tracker/issues/303) | AND-HAPI-08 · Health API tests | P0 | AND-HAPI-05 | ✅ |

**Details:**

- **AND-HAPI-01**
  - **Scope:** move the inline queries out of `lib/health/data.ts` into `*ForUser(userId, …)` functions. The web loaders become thin wrappers.
  - **Done when:** the web is unchanged, and every loader has a userId version.
- **AND-HAPI-02**
  - **Scope:** read and save the profile, onboarding, recalculated targets and health settings.
  - **Done when:** onboarding from the app produces the same targets as the web.
- **AND-HAPI-03**
  - **Scope:** dashboard data for `range` and `date`, as `getHealthView` (`lib/health/view-range.ts`) computes them, with "today" from `X-Timezone`.
  - **Done when:** the numbers match the web dashboard for each range.
- **AND-HAPI-04**
  - **Scope:** meals and food entries (create, edit, delete, restore), food search (the existing route), custom foods, recent foods, quick add and repeat.
  - **Done when:** a meal logged in the app shows the same nutrients on the web.
- **AND-HAPI-05**
  - **Scope:** create, edit and delete, with `loggedAt`, the no-future-time rule, and undo tokens (`lib/health/undo-token.ts`).
  - **Done when:** undo restores the entry, and the future-time rule matches the web.
- **AND-HAPI-06**
  - **Scope:** the data for the calories, macro, micronutrient, water, steps, workout and weight detail pages.
  - **Done when:** each matches its web page.
- **AND-HAPI-07**
  - **Scope:** the food catalog import (a multipart upload) and the JSON and CSV health export, both on the token.
  - **Done when:** both work from a token client.
- **AND-HAPI-08**
  - **Scope:** ownership (another user's ids answer "not found"), the future-time rule across timezones, and undo tokens.
  - **Done when:** the tests run in `npm test`.

**Notes:** routes live under `/api/v1/health/*`; "today" and the no-future-time rule come from the `X-Timezone` header (`healthClock` in `lib/api/health.ts`), where the web uses its `health-tz` cookie. Every `lib/health/data.ts` loader has a `*ForUser(userId, …)` version, the web loaders wrap them. The food import (preview then commit, multipart) and the data export moved into `lib/health/food-import-form.ts` and `lib/health/export.ts` so the web and the API share them. The seven detail pages are one endpoint, `GET /health/detail/:metric`. Quick add is `GET /health/foods/recent` plus `POST /health/meals`. Delete and merge answer with an `undoToken`, restored through `POST /health/{entries,water,activity}/restore`.

### Android Spec 6 · Finance API · [#257](https://github.com/Rajnish-J/Task-Tracker/issues/257) · ✅ Closed

**Branch:** `feat/android-finance-api` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** everything the Finance Tracker does can be reached through `/api/v1`.

**Notes:** routes live under `/api/v1/finance/*`; "today" comes from the `X-Timezone` header. Every `lib/finance/data.ts` loader has a `*ForUser(userId, …)` version (the web loaders wrap them) and the routes' other reads are `load*` helpers there, so no route touches the connection. `lib/finance/view-data.ts` takes a userId too. The export download moved into `lib/finance/export-download.ts` so the web route and `GET /finance/export` share it. Transfers use `kind: "transfer"` on the transaction endpoints. Delete answers an `undoToken`, restored through `POST /finance/transactions/restore`. The import is `POST /finance/import/preview` then `/commit` (multipart; the preview's `fileHash` is checked on commit), with history on `GET /finance/import` and undo on `DELETE /finance/import/:batchId`. An unreadable workbook is a 422 `import_file`.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#304](https://github.com/Rajnish-J/Task-Tracker/issues/304) | AND-FAPI-01 · Setup, settings and recurring on open | P0 | AND-API-03 | ✅ |
| [#305](https://github.com/Rajnish-J/Task-Tracker/issues/305) | AND-FAPI-02 · Overview, ledger and months | P0 | AND-FAPI-01 | ✅ |
| [#306](https://github.com/Rajnish-J/Task-Tracker/issues/306) | AND-FAPI-03 · Transactions | P0 | AND-FAPI-01 | ✅ |
| [#307](https://github.com/Rajnish-J/Task-Tracker/issues/307) | AND-FAPI-04 · Accounts | P0 | AND-FAPI-01 | ✅ |
| [#308](https://github.com/Rajnish-J/Task-Tracker/issues/308) | AND-FAPI-05 · Budgets and recurring | P0 | AND-FAPI-01 | ✅ |
| [#309](https://github.com/Rajnish-J/Task-Tracker/issues/309) | AND-FAPI-06 · Reports and categories | P0 | AND-FAPI-01 | ✅ |
| [#310](https://github.com/Rajnish-J/Task-Tracker/issues/310) | AND-FAPI-07 · Excel import and export | P0 | AND-FAPI-01 | ✅ |
| [#311](https://github.com/Rajnish-J/Task-Tracker/issues/311) | AND-FAPI-08 · Finance API tests | P0 | AND-FAPI-03 | ✅ |

**Details:**

- **AND-FAPI-01**
  - **Scope:** setup status and the setup wizard (`completeFinanceSetupCore`), settings, and deleting all finance data. Also an endpoint the app calls on open, which runs `generateAutoOccurrencesCore` the way the finance layout does.
  - **Done when:** setup from the app is idempotent, like the web's.
- **AND-FAPI-02**
  - **Scope:** the overview widgets for a `month`, account balances, the months chain, a month statement (all accounts or one), and the carry-forward explanation.
  - **Done when:** every figure matches the web for the same month.
- **AND-FAPI-03**
  - **Scope:**
    - the list, with the web's filters, search and cursor paging;
    - create, update, delete, restore (undo token) and bulk update;
    - transfers;
    - budget warnings returned with an add.
  - **Done when:** the 10k / 8k carry-forward example behaves as on the web.
- **AND-FAPI-04**
  - **Scope:** CRUD, reorder, the opening balance and its date, archive and unarchive, moving transactions, the delete rules, and reconcile.
  - **Done when:** the refusals and messages are the same as the web's.
- **AND-FAPI-05**
  - **Scope:**
    - budgets: set, clear, copy last month, make defaults, edit all;
    - recurring rules: CRUD, pause, resume;
    - the due list: post, skip, post all;
    - suggestions.
  - **Done when:** both match the web's pages.
- **AND-FAPI-06**
  - **Scope:** report data for a `range` and an `account`, and categories: CRUD, merge preview and commit, reorder, archive.
  - **Done when:** report KPIs equal the months chain, as on the web.
- **AND-FAPI-07**
  - **Scope:**
    - a multipart `.xlsx` upload to preview and commit, with the decisions re-sent on each change and the file's sha256 checked on commit;
    - import history and undo;
    - the Excel and CSV export, on the token.
  - **Done when:** importing the anonymised fixtures through the API gives the same results as `npm run db:finance:import`.
- **AND-FAPI-08**
  - **Scope:** ownership, kind rules, paging, undo and import, all through the API.
  - **Done when:** the tests run in `npm test`.

### Android Spec 7 · Expo App Foundation · [#258](https://github.com/Rajnish-J/Task-Tracker/issues/258) · ✅ Closed

**Branch:** `feat/android-app-foundation` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** an Expo app in `mobile/` that builds, talks to the API, caches reads and looks like the web.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#312](https://github.com/Rajnish-J/Task-Tracker/issues/312) | AND-APP-01 · Scaffold `mobile/` | P0 | AND-API-05 | ✅ |
| [#313](https://github.com/Rajnish-J/Task-Tracker/issues/313) | AND-APP-02 · Shared-code bridge | P0 | Sharing `lib/` code with the Expo app, AND-API-04 | ✅ |
| [#314](https://github.com/Rajnish-J/Task-Tracker/issues/314) | AND-APP-03 · API client | P0 | AND-APP-01 | ✅ |
| [#315](https://github.com/Rajnish-J/Task-Tracker/issues/315) | AND-APP-04 · Data layer and cached reads | P0 | AND-APP-03 | ✅ |
| [#316](https://github.com/Rajnish-J/Task-Tracker/issues/316) | AND-APP-05 · Theme | P0 | AND-APP-01 | ✅ |
| [#317](https://github.com/Rajnish-J/Task-Tracker/issues/317) | AND-APP-06 · Tooling and CI | P0 | AND-APP-01 | ✅ |
| [#318](https://github.com/Rajnish-J/Task-Tracker/issues/318) | AND-APP-07 · Minimum version gate | P1 | AND-APP-03, API versioning for sideloaded APKs | ✅ |

**Details:**

- **AND-APP-01**
  - **Scope:**
    - the current Expo SDK, strict TypeScript and Expo Router;
    - `app.config.ts`, with the name, package id and `tasktracker` scheme;
    - the API base URL per environment: the LAN for development, the Vercel URL for preview and production;
    - EAS `development` and `preview` profiles;
    - the `mobile/package.json` scripts.
  - **Done when:** the app opens in a development build on an emulator and on a phone.
- **AND-APP-02**
  - **Scope:** import the allowlisted pure modules and API contracts from `lib/`. A lint rule fails on `db`, `next/*` or Node-only imports.
  - **Done when:** the app validates a form with the web's Zod schema.
- **AND-APP-03**
  - **Scope:** a typed fetch client that:
    - sends the token from SecureStore, and `X-Timezone`;
    - decodes the envelope;
    - shows the web's error messages;
    - sends a 401 to sign-in.
  - **Done when:** every screen calls the API through it.
- **AND-APP-04**
  - **Scope:**
    - TanStack Query, with the cache persisted to device storage;
    - an offline banner;
    - writes disabled offline, with a clear message;
    - the cache wiped on sign-out.
  - **Done when:** a viewed screen still shows its data in airplane mode, and nothing can be saved offline.
- **AND-APP-05**
  - **Scope:** the web's colour tokens as a React Native theme (light, dark and system), the module accents, lucide icons, and the font choice from preferences.
  - **Done when:** a screen reads the same as its web page in both themes.
- **AND-APP-06**
  - **Scope:** eslint, `tsc`, jest-expo unit tests, and a `mobile` job in `.github/workflows/ci.yml`.
  - **Done when:** CI fails on a type error in `mobile/`.
- **AND-APP-07**
  - **Scope:** read `/api/v1/meta` at launch. Below `minAppVersion`, show an Update screen that links the latest APK.
  - **Done when:** raising `minAppVersion` on the server blocks an older build.

### Android Spec 8 · Sign-in & App Shell · [#259](https://github.com/Rajnish-J/Task-Tracker/issues/259) · ✅ Closed

**Branch:** `feat/android-auth-and-shell` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:**
- sign in with email or Google;
- move between the three trackers;
- manage settings, notifications and signed-in devices.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| – | AND-SHELL-01 · Email sign-in and session | P0 | Better Auth sign-in from the Expo app, AND-APP-03 | ✅ |
| – | AND-SHELL-02 · Google sign-in | P0 | Google OAuth client and EAS project | ✅ |
| – | AND-SHELL-03 · Module shell | P0 | Android look and feel | ✅ |
| – | AND-SHELL-04 · Space switcher | P0 | AND-SHELL-03 | ✅ |
| – | AND-SHELL-05 · Settings and delete account | P0 | AND-TAPI-06 | ✅ |
| – | AND-SHELL-06 · Notifications list | P0 | AND-TAPI-05 | ✅ |
| – | AND-SHELL-07 · About and What's new | P1 | AND-APP-01 | ✅ |
| – | AND-SHELL-08 · Active sessions screen | P0 | AND-ACL-05 | ✅ |

**Details:**

- **AND-SHELL-01**
  - **Scope:** sign in and sign up with email and password (the rules in `app/login/schema.ts`), restore the session at launch, and sign out (clearing the token and the cache).
  - **Done when:** the app reopens signed in, and sign-out leaves no data behind.
- **AND-SHELL-02**
  - **Scope:** Google sign-in through better-auth's Expo flow and the `tasktracker://` redirect.
  - **Done when:** the same Google account lands on the same user as on the web.
- **AND-SHELL-03**
  - **Scope:** switching between Tasks, Health and Finance (from `lib/modules.ts`), each with its bottom tabs and More, and a header with the profile chip.
  - **Done when:** every module can be reached in one tap from any screen.
- **AND-SHELL-04**
  - **Scope:** personal and team spaces for the Task Tracker, like the web's space switcher.
  - **Done when:** switching space reloads the tree and board for that space.
- **AND-SHELL-05**
  - **Scope:** General, Appearance and Notifications settings, synced through the preferences API, and delete account (better-auth's `deleteUser`).
  - **Done when:** a setting changed in the app shows on the web.
- **AND-SHELL-06**
  - **Scope:** the notification list with invite actions, polled every 15 seconds while the app is in the foreground, and an unread badge.
  - **Done when:** a team invite sent on the web appears within 15 seconds.
- **AND-SHELL-07**
  - **Scope:** the app and API versions, and the changelog from `content/changelog.json`.
  - **Done when:** it shows the current web release notes.
- **AND-SHELL-08**
  - **Scope:** list the account's sessions, revoke one, and sign out other devices. A revoked device lands on sign-in.
  - **Done when:** revoking the phone from the web signs the app out on its next request.

### Android Spec 9 · Mobile UI Kit · [#260](https://github.com/Rajnish-J/Task-Tracker/issues/260) · ✅ Closed

**Branch:** `feat/android-ui-kit` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the shared building blocks every screen uses. Dates and times always use Android's own pickers.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| – | AND-UI-01 · Date and time fields on Android's pickers | P0 | AND-APP-05 | ✅ |
| – | AND-UI-02 · Form inputs | P0 | AND-APP-02 | ✅ |
| – | AND-UI-03 · Sheets, confirms and toasts | P0 | AND-APP-05 | ✅ |
| – | AND-UI-04 · Lists and states | P0 | AND-APP-04 | ✅ |
| – | AND-UI-05 · Charts | P0 | React Native charts library | ✅ |
| – | AND-UI-06 · Accessibility and haptics | P1 | AND-UI-02 | ✅ |

**Details:**

- **AND-UI-01**
  - **Scope:** `DateField`, `TimeField` and `DateTimeField` on `@react-native-community/datetimepicker` (Android's system dialogs), with:
    - min and max;
    - local `YYYY-MM-DD` and `HH:mm` values;
    - no future time on today, with the web's message;
    - the month and year jump from the system calendar.

    There is no custom JS picker anywhere in the app.
  - **Done when:** it's checked on an emulator and a real phone, including a picker opened over a form, and a rotation.
- **AND-UI-02**
  - **Scope:** text and number fields, a paise amount field (₹, Indian grouping), select sheets, choice chips, validation messages from the shared Zod schemas, and a keyboard-aware layout.
  - **Done when:** the transaction and meal forms use them.
- **AND-UI-03**
  - **Scope:** bottom-sheet forms, confirm dialogs, and toasts with Undo (using the server's undo tokens).
  - **Done when:** deleting and then undoing a transaction restores it.
- **AND-UI-04**
  - **Scope:** FlashList, pull-to-refresh, skeletons, empty and error states with Retry, and cursor paging.
  - **Done when:** 1,000 transactions scroll smoothly on a mid-range phone.
- **AND-UI-05**
  - **Scope:** area, bar, line, donut, progress ring and sparkline charts, with the web palette, in both themes, with touch tooltips and an accessible summary.
  - **Done when:** the health dashboard and finance reports render with them.
- **AND-UI-06**
  - **Scope:** TalkBack labels, 48dp touch targets, font scaling to 200%, and haptics on save and delete.
  - **Done when:** a TalkBack pass over the main flows finds no unlabelled control.

### Android Spec 10 · Tasks Screens · [#261](https://github.com/Rajnish-J/Task-Tracker/issues/261) · ✅ Closed

**Branch:** `feat/android-tasks-screens` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the whole Task Tracker on a phone, in personal and team spaces.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| – | AND-TASK-01 · Dashboard | P0 | AND-TAPI-02, AND-SHELL-03 | ✅ |
| – | AND-TASK-02 · Sections and projects | P0 | AND-TAPI-03 | ✅ |
| – | AND-TASK-03 · Project board on a phone | P0 | Android look and feel, AND-TAPI-03 | ✅ |
| – | AND-TASK-04 · Task sheet | P0 | AND-UI-01, AND-TAPI-03 | ✅ |
| – | AND-TASK-05 · Section board | P0 | AND-TAPI-02 | ✅ |
| – | AND-TASK-06 · Timeline | P1 | AND-TAPI-04 | ✅ |
| – | AND-TASK-07 · Teams | P0 | AND-TAPI-05 | ✅ |

**Details:**

- **AND-TASK-01**
  - **Scope:** the dashboard's counts and lists.
  - **Done when:** it matches the web dashboard.
- **AND-TASK-02**
  - **Scope:** the tree, and creating, renaming and deleting sections, projects and columns.
  - **Done when:** a change made in the app shows on the web.
  - **Built:** columns are created, renamed and deleted from the project board (hold a column name), where the web does it.
- **AND-TASK-03**
  - **Scope:** the columns and task cards, and moving tasks between columns.
  - **Done when:** a move made in the app shows on the web board.
- **AND-TASK-04**
  - **Scope:** create and edit a task: title, description, due date (`DateField`), tags and the story-task checklist; plus delete.
  - **Done when:** every field round-trips with the web.
- **AND-TASK-05**
  - **Scope:** the section board.
  - **Done when:** it matches the web section board.
- **AND-TASK-06**
  - **Scope:** a timeline that's readable on a phone: scroll by week, or a date list.
  - **Done when:** it shows the same tasks as the web timeline.
- **AND-TASK-07**
  - **Scope:** teams: list, create, team detail, invite, respond to invites, and members and permissions.
  - **Done when:** a team created in the app works on the web.

### Android Spec 11 · Health Screens · [#262](https://github.com/Rajnish-J/Task-Tracker/issues/262) · ✅ Closed

**Branch:** `feat/android-health-screens` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the whole Health Tracker on a phone.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| – | AND-HEALTH-01 · Onboarding | P0 | AND-HAPI-02, AND-UI-01 | ✅ |
| – | AND-HEALTH-02 · Dashboard | P0 | Android look and feel, AND-HAPI-03, AND-UI-05 | ✅ |
| – | AND-HEALTH-03 · Add flows: water and meals | P0 | AND-HAPI-04, AND-HAPI-05, AND-UI-01 | ✅ |
| – | AND-HEALTH-04 · Activity and weight logging | P0 | AND-HAPI-05, AND-UI-01 | ✅ |
| – | AND-HEALTH-05 · Detail screens | P0 | AND-HAPI-06 | ✅ |
| – | AND-HEALTH-06 · Food catalog and import | P1 | AND-HAPI-04, AND-HAPI-07 | ✅ |
| – | AND-HEALTH-07 · Health settings and export | P1 | AND-HAPI-02, AND-HAPI-07 | ✅ |

**Details:**

- **AND-HEALTH-01**
  - **Scope:** the onboarding wizard, with date of birth on the system date picker.
  - **Done when:** it saves the same profile and targets as the web.
- **AND-HEALTH-02**
  - **Scope:** the range, the ‹ › Today day anchor, the KPI cards, the charts and Recent.
  - **Done when:** the figures match the web for every range.
- **AND-HEALTH-03**
  - **Scope:** the category chooser, water presets with date and time, the meal composer with food search, quick add, recent foods and repeat.
  - **Done when:** an earlier-time entry shows at that time on the web.
- **AND-HEALTH-04**
  - **Scope:** steps, workouts and weigh-ins, each with a date and a time.
  - **Done when:** they show in the web tables and in Recent.
- **AND-HEALTH-05**
  - **Scope:** the calories, macros, micronutrients, water, steps, workouts and weight screens, with edit and delete, and Undo.
  - **Done when:** each matches its web page.
- **AND-HEALTH-06**
  - **Scope:** food search, custom foods, editing foods, and the catalog import.
  - **Done when:** a custom food made in the app can be logged on the web.
- **AND-HEALTH-07**
  - **Scope:** the profile, targets and units, and the JSON and CSV export through the share sheet.
  - **Done when:** both match the web.

**Built:**

- The Today tab and the Trends tab are the same dashboard, opened on Today and on 7 days; every range and the ‹ › Today anchor work on both. A dashboard card opens its detail screen, and the detail screens are also listed on the More tab.
- Until onboarding is saved, every health screen sends the person to the onboarding wizard.
- The seven detail pages are one screen (`/health/detail?metric=`). Meals and water are edited there (quantity, amount); workouts and weigh-ins are changed by deleting and logging again (a second weigh-in on the same date replaces the first). Deleting a meal entry, a drink or a workout offers Undo; a weigh-in has no undo token on the server, so it asks to confirm instead.
- The food catalog import takes pasted CSV or JSON (the server accepts `payload` as text), previews it, then imports. Choosing a file needs a document picker that the app doesn't ship yet, so it's left for later.
- The export fetches the file from `/health/export` and hands it to Android's share sheet as text, so it can be saved or sent. Units show metric only, as on the web.


### Android Spec 12 · Finance Screens · [#263](https://github.com/Rajnish-J/Task-Tracker/issues/263) · ✅ Closed

**Branch:** `feat/android-finance-screens` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the whole Finance Tracker on a phone, carry-forward included.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| – | AND-FIN-01 · Setup wizard | P0 | AND-FAPI-01 | ✅ |
| – | AND-FIN-02 · Overview | P0 | Android look and feel, AND-FAPI-02 | ✅ |
| – | AND-FIN-03 · Transactions and transfers | P0 | AND-FAPI-03, AND-UI-01, AND-UI-02 | ✅ |
| – | AND-FIN-04 · Months and statement | P0 | AND-FAPI-02 | ✅ |
| – | AND-FIN-05 · Accounts and reconcile | P0 | AND-FAPI-04 | ✅ |
| – | AND-FIN-06 · Budgets and recurring | P0 | AND-FAPI-05 | ✅ |
| – | AND-FIN-07 · Reports | P0 | AND-FAPI-06, AND-UI-05 | ✅ |
| – | AND-FIN-08 · Categories and settings | P0 | AND-FAPI-06 | ✅ |
| – | AND-FIN-09 · Excel import and export | P0 | AND-FAPI-07 | ✅ |

**Details:**

- **AND-FIN-01**
  - **Scope:** the three-step setup wizard.
  - **Done when:** finishing it in the app equals finishing it on the web.
- **AND-FIN-02**
  - **Scope:** the carry-forward hero, the accounts strip, budgets, due recurring, recent transactions, the 6-month trend and the month picker.
  - **Done when:** every figure matches the web for the same month.
- **AND-FIN-03**
  - **Scope:**
    - the list, filters and search;
    - add and edit (date on `DateField`);
    - delete with Undo;
    - multi-select;
    - repeat;
    - transfers.
  - **Done when:** the 10k / 8k carry-forward example holds after an edit made in the app.
- **AND-FIN-04**
  - **Scope:** the months chain, the month statement, and the carry-forward explanation.
  - **Done when:** the chain links and the statements balance, as on the web.
- **AND-FIN-05**
  - **Scope:** the accounts list and detail, reorder, the opening balance, archive, move, delete and reconcile.
  - **Done when:** the refusals and totals match the web.
- **AND-FIN-06**
  - **Scope:** the budgets page and the recurring page, including the due list.
  - **Done when:** post, skip and budget edits match the web.
- **AND-FIN-07**
  - **Scope:** the report KPIs and charts, for a range and an account.
  - **Done when:** the KPIs equal the months chain.
- **AND-FIN-08**
  - **Scope:** the categories tree (create, edit, merge, reorder, archive) and finance settings.
  - **Done when:** a merge made in the app keeps every month's totals.
- **AND-FIN-09**
  - **Scope:** pick an `.xlsx` with the document picker and run the import wizard, and share an Excel or CSV export through Android's share sheet.
  - **Done when:** importing the fixtures from the phone matches the web's import.

**Built:**

- Until setup is saved, every finance screen sends the person to the setup wizard (start → accounts → categories). `GET /finance/setup` now also returns the default category list, so the app shows the same set as the web. Opening Finance posts what auto-mode recurring rules have come due (`POST /finance/on-open`).
- The month picker (‹ Nov 2026 ›) is shared by Overview, Transactions and Budgets. The carry-forward figure opens an explanation sheet (previous month's equation, starting balances, adjustments, per-account shares) from the Overview, the Months chain and the statement.
- Transactions: day-grouped list with search, type, account and category filters, and an "All time" switch; long-press selects several for bulk delete (with Undo) or change of category or account; one form adds, edits and repeats, and carries transfers. Editing shows how the carried-forward amount will change. A balance adjustment is edited from the account's Reconcile, not here. Rows on the Overview open the list.
- Months chain and the month statement (per account, running balance, spend by category) use the web's builders, so the chain links and the statements balance.
- Accounts: reorder with up/down buttons (no drag), opening balance with the "every month from … changes by …" note, archive, move all transactions, delete (the server's refusals show as they do on the web), and reconcile with the computed balance for the chosen date.
- Budgets: set a default or this month's amount, clear, copy last month (previewed, overwrite confirmed), make this month's amounts the defaults. "Edit all" isn't in the app. Recurring: due list with Post (optionally with another amount), Skip and Post all, the rules, what is coming, and suggestions that prefill the rule form.
- Reports: range and account, KPIs, income and spent per month, balance, category breakdown, month comparison and top spends.
- Categories: tree with create, edit, merge (budgets on both sides are added together only after confirming), reorder, archive and delete. Finance settings hold the default account, export and import links, and delete-all-data (type DELETE).
- Import: picks an `.xlsx` with the document picker, shows the server's preview (counts, month checks, rows), takes category and account choices, then commits with the preview's file hash; past imports can be undone. Export downloads the Excel or CSV file and opens Android's share sheet. This adds `expo-document-picker`, `expo-file-system` and `expo-sharing` to the app, so a new EAS build is needed. They haven't been run on a device.
- Types for the finance responses are declared in `mobile/src/lib/finance/types.ts` (not imported from the server's query modules, which reach the database and `node:crypto`).


### Android Spec 13 · AI Chat · [#264](https://github.com/Rajnish-J/Task-Tracker/issues/264) · ✅ Closed

**Branch:** `feat/android-chat` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** the Groq chat assistant, with saved conversations, on a phone.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#356](https://github.com/Rajnish-J/Task-Tracker/issues/356) | AND-CHAT-01 · Conversations | P0 | AND-TAPI-07 | ✅ |
| [#357](https://github.com/Rajnish-J/Task-Tracker/issues/357) | AND-CHAT-02 · Streaming chat | P0 | Streaming chat on React Native, AND-TAPI-07 | ✅ |
| [#358](https://github.com/Rajnish-J/Task-Tracker/issues/358) | AND-CHAT-03 · Chat settings | P1 | AND-SHELL-05 | ✅ |

**Details:**

- **AND-CHAT-01**
  - **Scope:** list, open, rename and delete conversations.
  - **Done when:** the list matches the web's.
- **AND-CHAT-02**
  - **Scope:** streamed replies, tool calls shown as on the web, the model choice, the tools sheet, and Stop.
  - **Done when:** a task created by the assistant in the app shows on the web board.
- **AND-CHAT-03**
  - **Scope:** the chat settings, synced through preferences.
  - **Done when:** a change made in the app shows on the web.

**Notes:**
- The stream is read with `expo/fetch` (the default of "Streaming chat on React Native").
- `GET /api/chat/conversations` takes an optional `?limit` (up to 500) so the app's list matches the web's.
- Stopping a reply may not save the partial text, on the web and in the app: the server saves the assistant's messages only after the stream finishes.
- Not yet tried on a device or against a live server.

### Android Spec 14 · Local Reminders · [#265](https://github.com/Rajnish-J/Task-Tracker/issues/265) · ✅ Closed

**Branch:** `feat/android-reminders` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** on-device reminders for due tasks, due payments and water, with no server push.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#359](https://github.com/Rajnish-J/Task-Tracker/issues/359) | AND-REM-01 · Reminder engine | P0 | AND-APP-04 | ✅ |
| [#360](https://github.com/Rajnish-J/Task-Tracker/issues/360) | AND-REM-02 · Task due reminders | P0 | Reminder set for v1, AND-REM-01 | ✅ |
| [#361](https://github.com/Rajnish-J/Task-Tracker/issues/361) | AND-REM-03 · Recurring payment reminders | P0 | Reminder set for v1, AND-REM-01 | ✅ |
| [#362](https://github.com/Rajnish-J/Task-Tracker/issues/362) | AND-REM-04 · Water reminders | P1 | Reminder set for v1, AND-REM-01 | ✅ |
| [#363](https://github.com/Rajnish-J/Task-Tracker/issues/363) | AND-REM-05 · Reminder settings | P0 | Reminder set for v1, AND-TAPI-06 | ✅ |

**Details:**

- **AND-REM-01**
  - **Scope:**
    - local scheduling with `expo-notifications`;
    - Android notification channels;
    - the permission prompt on Android 13 and later;
    - rescheduling when data changes and at app open;
    - tapping a reminder opens the right screen.
  - **Done when:** reminders fire with the app closed, and survive a reboot.
- **AND-REM-02**
  - **Scope:** a reminder on each task's due date, at the chosen time.
  - **Done when:** editing or completing the task moves or cancels its reminder.
- **AND-REM-03**
  - **Scope:** a reminder on each recurring rule's due day.
  - **Done when:** posting or skipping the occurrence cancels it.
- **AND-REM-04**
  - **Scope:** water reminders at an interval, within set hours.
  - **Done when:** they stop for the day once the water goal is met.
- **AND-REM-05**
  - **Scope:** on/off and times per reminder type, and quiet hours, stored in `UserPreference` so they follow the user to a new phone.
  - **Done when:** the settings survive a reinstall after sign-in.

**Notes:**
- Settings live under `reminders` in the preferences (no migration). The server must be deployed with this spec before they save.
- The next 14 days are scheduled (water: 3), the soonest 100. They are rebuilt at app open, on return to the app and after each saved change, so a change made on the web or by the chat assistant applies the next time the app is opened.
- Alarms are inexact: a reminder can arrive a few minutes late.
- Story tasks have no reminders. Payment notifications leave out the amount (lock screen).
- Needs a new EAS build (`expo-notifications`). Firing with the app closed, surviving a reboot and tap routing are not yet tried on a device.

### Android Spec 15 · Release & Quality · [#266](https://github.com/Rajnish-J/Task-Tracker/issues/266) · ⬜ Open

**Branch:** `feat/android-release-and-quality` from `feat/android-app`, with a PR into `feat/android-app`. **Goal:** an installable, signed APK, a tested app, and the steps to repeat both.

| # | Sub-issue | Priority | Blocked by | Status |
| - | --- | --- | --- | --- |
| [#364](https://github.com/Rajnish-J/Task-Tracker/issues/364) | AND-REL-01 · App identity | P0 | Google OAuth client and EAS project | 🟡 Code done; not seen on a device |
| [#365](https://github.com/Rajnish-J/Task-Tracker/issues/365) | AND-REL-02 · APK builds and signing | P0 | Google OAuth client and EAS project | 🟡 Profiles done; no APK built yet |
| [#366](https://github.com/Rajnish-J/Task-Tracker/issues/366) | AND-REL-03 · Version and update process | P0 | API versioning for sideloaded APKs, AND-APP-07 | 🟡 Written; full release not tried |
| [#367](https://github.com/Rajnish-J/Task-Tracker/issues/367) | AND-REL-04 · Android QA matrix | P0 | Specs 10–14 | 🟡 Matrix written; no row run |
| [#368](https://github.com/Rajnish-J/Task-Tracker/issues/368) | AND-REL-05 · README for the app | P0 | AND-REL-02 | 🟡 Written; not followed by a new person |

**Details:**

- **AND-REL-01**
  - **Scope:** the app name, icon, adaptive icon, splash screen, package id and `versionCode` scheme.
  - **Done when:** the installed app shows its own icon and name.
- **AND-REL-02**
  - **Scope:** EAS `preview` and `production` profiles that produce APKs, the EAS-managed keystore, and an install link.
  - **Done when:** a fresh phone installs the APK from the link.
- **AND-REL-03**
  - **Scope:** when to raise `minAppVersion`, and where the latest APK link lives.
  - **Done when:** the process is written down and was tried once.
- **AND-REL-04**
  - **Scope:** a test pass covering:
    - devices and Android versions;
    - both themes;
    - the offline cache;
    - the date and time pickers;
    - every sign-in path;
    - revoking a session.

    The results are recorded.
  - **Done when:** every row has been run and its result recorded.
- **AND-REL-05**
  - **Scope:** how to run the app in a development build, the environment it needs, and how to build and install the APK.
  - **Done when:** someone new can build the APK from the README alone.
