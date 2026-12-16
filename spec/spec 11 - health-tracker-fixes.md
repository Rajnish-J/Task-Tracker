---
spec: "Health Tracker Fixes"
slug: health-tracker-fixes
module: health
status: in-progress
branch: fixes/health-tracker
order: 11
depends_on: ["health-nutrition-tracking", "health-hydration", "health-dashboard", "health-body-metrics-and-goals", "health-food-catalog"]
---

# Spec: Health Tracker Fixes

GitHub: [Spec 11 · Health Tracker Fixes](https://github.com/Rajnish-J/Task-Tracker/issues/211) · decisions on the [Health Tracker fixes: wayfinder map](https://github.com/Rajnish-J/Task-Tracker/issues/207)

## 1. Context & goals

Using the shipped Health Tracker turned up four bugs, and a fifth need came up while reviewing the fixes (settings that are shared by the three trackers and follow the user to every device):

1. Water and meals can only be logged at the moment you press Save, not at the time you actually drank or ate.
2. You can't open a specific day, or step a day back or forward. The ranges always end today.
3. Settings, where the food catalog lives, has no way to add one food by hand.
4. During first-run onboarding, the date of birth can't be picked reliably by year, month and day.
5. Appearance and other general settings live in the browser, so they don't follow the user to another device, and Health and Finance settings have no General section.

Goals:

- Every log records when it happened. The default is now, and it is easy to change.
- Any past day can be reached in one or two clicks, from any health page.
- A custom food can be created from Settings.
- A new user can enter any valid date of birth on the first try, by keyboard or touch.
- Preferences are saved to the account and shown on every device, in every tracker.
- Health and Finance settings show General (account, appearance, notifications) plus their own tabs.

## 2. Branching

Each sub-issue is built on its own branch, taken from `fixes/health-tracker`, with a PR back into `fixes/health-tracker`. Once all six are merged, the owner opens one PR from `fixes/health-tracker` to `main`.

| Sub-issue | Branch |
| --- | --- |
| HT-FIX-01 | `fix/health-log-time` |
| HT-FIX-02 | `fix/health-day-navigation` |
| HT-FIX-03 | `fix/health-onboarding-dob` |
| HT-FIX-04 | `fix/health-settings-add-food` |
| HT-FIX-05 | `fix/synced-preferences` |
| HT-FIX-06 | `fix/general-settings-tabs` (stacked on HT-FIX-05; retarget to `fixes/health-tracker` once it merges) |

## 3. Sub-issues

### HT-FIX-01 · Log water and meals at an earlier time

- **Sub-issue:** Log water and meals at an earlier time
- **Type:** Full stack (DB + mutations + UI)
- **Priority:** P0
- **Branch:** `fix/health-log-time` from `fixes/health-tracker`

**Problem**

The water and meal dialogs let you pick a date, but not a time. Every entry is stamped with the moment you press Save, so a glass of water drunk at 8:00 and logged at 11:00 shows as 11:00. `WaterLog.loggedAt` exists but is never set by the write path. `MealLog` has no time column at all.

**Tasks**

- [ ] Migration `drizzle/0011_health_meal_logged_at.sql`: add `MealLog."loggedAt" timestamp NULL`, then update `lib/db/health-schema.ts`.
- [ ] Add an optional `time` (`HH:mm`) to the water and meal schemas. Combine date + time in the user's health timezone into one instant.
- [ ] `addWater`, `createMeal` and `updateMeal` set `loggedAt`:
  - from date + time when a time is given;
  - now, when no time is given for today;
  - 12:00 local, when no time is given for a back-dated day.
- [ ] A "Time" input next to the date in the water dialog and the meal dialog. It defaults to the current time and resets on every open. Quick-add presets keep "now".
- [ ] Water log and meal lists sort and show by `loggedAt`, falling back to `createdAt` for old meal rows.

**Acceptance criteria**

- [ ] Logging 500 ml at 08:00 today shows 08:00 in the water log, ordered before an 11:00 entry.
- [ ] Logging a meal for yesterday at 13:30 stores that instant and shows 1:30 PM.
- [ ] Saving without touching the time still records "now".
- [ ] A time later than now on today is rejected with a field error.
- [ ] Existing meals with no `loggedAt` still display (they use `createdAt`).

### HT-FIX-02 · Go to a specific day, and step back or forward a day

- **Sub-issue:** Go to a specific day, and step back or forward a day
- **Type:** Frontend + data
- **Priority:** P0
- **Branch:** `fix/health-day-navigation` from `fixes/health-tracker`

**Problem**

The health pages only offer ranges that end today (`1d`, `3d`, `5d`, `7d`, `14d`, `30d`). You can't open a specific date, and you can't step to the day before or after.

**Tasks**

- [ ] `?date=YYYY-MM-DD` anchor in `lib/health/range.ts`:
  - `parseHealthDate`;
  - `buildHealthHref` drops `date` when it is today, invalid or in the future;
  - `resolveHealthRange(range, today, anchor?)` ends the window on the anchor.
- [ ] Labels: "Today" or "Last 7 days" when the anchor is today; otherwise "Mon, Mar 4" or "7 days to Mar 4". The previous-window delta follows the anchor.
- [ ] `HealthRangeFilter`:
  - ‹ and › buttons that step one day (› is disabled on today);
  - a date picker (max today);
  - a "Today" reset when the anchor isn't today.
- [ ] Pass the anchor through every page that resolves a range: dashboard, water, steps, activity, weight, calories/macros and micro-nutrients. Keep `?date=` on the metric tabs and the rail links.
- [ ] Add dialogs opened while a past day is shown default their date to that day.
- [ ] Unit tests for parse, build and resolve with an anchor.

**Acceptance criteria**

- [ ] `/health?date=<3 days ago>` shows that day's totals, and they match the water and calories pages for that date.
- [ ] ‹ and › move one day at a time, and browser back/forward retrace the steps.
- [ ] › is disabled on today; a future `?date=` falls back to today and replaces the URL.
- [ ] `?range=7d&date=2026-12-01` covers Nov 25 to Dec 1.

### HT-FIX-03 · Onboarding date of birth: pick year, month and day reliably

- **Sub-issue:** Onboarding date of birth: pick year, month and day reliably
- **Type:** Frontend
- **Priority:** P0
- **Branch:** `fix/health-onboarding-dob` from `fixes/health-tracker`

**Problem**

First-time health onboarding asks for a date of birth through a popover calendar. Its month and year dropdowns are base-ui `Select`s nested in the `Popover` (`components/ui/calendar.tsx` `CalendarDropdown`). Users can't reliably choose a year, month and day. The same field is used on Settings → Body.

**Tasks**

- [ ] Reproduce (onboarding and Settings, desktop and phone) and record the root cause in the PR.
- [ ] `DateOfBirthField`: three selects, Day / Month / Year.
  - Years run newest first, between the minimum and maximum ages in `HEALTH_LIMITS.ageYears`.
  - Days clamp to the month's length, leap years included.
  - It emits the same `YYYY-MM-DD` value with a hidden input `name="dateOfBirth"`.
- [ ] Use it in `onboarding-wizard.tsx` and in Settings `DobField`, keeping the existing error and hint ids.
- [ ] Replace the `dobMin` arithmetic (`(max + 1) * 366` days) with a calendar-year subtraction.
- [ ] If the nested Select is the root cause, fix `CalendarDropdown` too, so other dropdown calendars work.

**Acceptance criteria**

- [ ] A new user can choose 29 Feb 1996 in onboarding, using only the keyboard or only taps.
- [ ] Picking February after the 31st clamps the day to the month's last day.
- [ ] Years outside the allowed ages aren't offered; the server validation is unchanged.
- [ ] Settings shows and saves the same date.

### HT-FIX-04 · Add a custom food from Settings

- **Sub-issue:** Add a custom food from Settings
- **Type:** Frontend
- **Priority:** P1
- **Branch:** `fix/health-settings-add-food` from `fixes/health-tracker`

**Problem**

You can only create a custom food from inside the meal dialog's search. Settings, where the food catalog is managed, offers "Import foods" but no way to add one food by hand.

**Tasks**

- [ ] An `AddCustomFoodButton` client component that opens the existing `CustomFoodDialog`, shows a success toast and calls `router.refresh()`.
- [ ] Put it in the Settings header next to "Import foods", and on `/health/settings/foods` and `/health/settings/foods/all`.

**Acceptance criteria**

- [ ] "Add food" in Settings opens the custom food form; saving it shows a toast.
- [ ] The new food appears in the all-foods list without a reload, and in the meal dialog's search.
- [ ] Validation errors are the same as when the food is created from the meal dialog.

### HT-FIX-05 · Save preferences in the database

- **Sub-issue:** [HT-FIX-05 · Save preferences in the database](https://github.com/Rajnish-J/Task-Tracker/issues/221)
- **Type:** Full-stack
- **Priority:** P0
- **Branch:** `fix/synced-preferences` from `fixes/health-tracker`

**Problem**

Theme, font, week start, task defaults and chat settings are kept in `localStorage`. Signing in on another device starts from the defaults.

**Tasks**

- [ ] A `UserPreference` table (one JSON row per user), migration `0012_user_preferences.sql`, applied with `npm run db:preferences`.
- [ ] `lib/preferences.ts`: shape, defaults and validation; invalid stored values are dropped one by one.
- [ ] `updatePreferences` server action that merges a patch key by key in the database, for the session user only. A default tag must belong to the user.
- [ ] `PreferencesProvider` / `PreferencesBoot` in the Task, Team, Health and Finance layouts: apply at once, save after a short delay, roll back with a toast on failure.
- [ ] Keep the `localStorage` copy of theme and font for the no-flash scripts; the saved value wins when it differs.
- [ ] Upload choices an older version kept only in the browser, once.
- [ ] `useWeekStartsOn`, `useTaskDefaults`, `useChatPreferences` keep their return shapes.

**Acceptance criteria**

- [ ] A theme, font or week start changed on one device shows on another after a reload.
- [ ] Two devices changing different settings don't overwrite each other.
- [ ] One user can't read or write another's preferences.
- [ ] A failed save reverts the change and shows a toast.

### HT-FIX-06 · General settings tabs in Health and Finance

- **Sub-issue:** [HT-FIX-06 · General settings tabs in Health and Finance](https://github.com/Rajnish-J/Task-Tracker/issues/222)
- **Type:** Frontend
- **Priority:** P0
- **Branch:** `fix/general-settings-tabs`, built on HT-FIX-05
- **Blocked by:** HT-FIX-05

**Problem**

Only the Task tracker has General, Appearance and Notifications settings. Health settings has a name field and a link back to Task settings; Finance has no General section.

**Tasks**

- [ ] Shared `AccountSettings`, `AppearanceSettings` and `NotificationsSettings` in `components/settings/`, used by all three trackers.
- [ ] `getGeneralSettingsData()` loads the account, sessions, linked accounts and notifications once.
- [ ] Health tabs: General, Appearance, Notifications, Body, Goal & activity, Targets, Units & data. `?tab=account` opens General.
- [ ] Finance tabs: General, Appearance, Notifications, Finance (default account, data links, export, danger zone).
- [ ] The delete-account danger zone appears only under General.

**Acceptance criteria**

- [ ] `/health/settings` and `/finance/settings` open on General.
- [ ] A theme change in one tracker shows in the others.
- [ ] Notifications lists the same items in all three trackers.

## 4. Out of scope

- **Google Fit live activity data.** Google closed new Fit API sign-ups in May 2024 and ends the APIs at the end of 2026; see [Google Fit live activity data](https://github.com/Rajnish-J/Task-Tracker/issues/208). A Google Health API integration would be a separate effort.
- Times on activity logs and body metrics. Those stay date-only.
- A calendar or month view of health data.

## 5. Definition of done

- [ ] All six sub-issues merged into `fixes/health-tracker`, each through its own PR.
- [ ] `npm run lint`, `npm run build` and `npx vitest run` pass on `fixes/health-tracker`.
- [ ] The migrations `0011` and `0012` are applied on the dev DB, and the `0012` snapshot is regenerated after `0011` merges.
- [ ] The acceptance criteria above are checked in a browser, signed in, at desktop and phone widths.
- [ ] `ISSUES.md` reflects the merged state.
