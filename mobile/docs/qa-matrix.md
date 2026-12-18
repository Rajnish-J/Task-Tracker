# Android QA matrix

**Status: no row has been run on a device or emulator yet.** Run it on an installed `preview` APK, against a server that has `/api/v1`, and replace `Not run` with `Pass` or `Fail` plus the issue number.

| Run | Date | Build (version / versionCode) | Server | Tester |
| --- | --- | --- | --- | --- |
| 1 | | | | |

## Devices and install

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| D1 | Android 7 or 8 (API 24–27, oldest supported): install, sign in, open each module | Runs; nothing clipped | Not run |
| D2 | Android 13 (API 33): same, and allow the notification prompt | Prompt appears once; app runs | Not run |
| D3 | Android 15 or 16 (API 35–36): same | Content clears the status and navigation bars | Not run |
| D4 | Small screen (about 5.5 in) with the largest system font | Screens scroll; buttons stay reachable | Not run |
| D5 | Fresh phone installs from the release link | APK downloads and installs | Not run |
| D6 | Look at the launcher, themed icons (Android 13+), splash and a notification | Own icon and name; no Expo artwork | Not run |
| D7 | Install a newer build over an older one | Upgrades in place and stays signed in | Not run |
| D8 | On a test server, set `MIN_APP_VERSION` above the installed version and relaunch | Update screen; its button opens the APK link | Not run |

## Themes (Settings → Appearance → Theme)

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| T1 | Light: visit Tasks, Health, Finance, Chat and Settings | Text, charts and sheets are readable | Not run |
| T2 | Dark: same screens | Same | Not run |
| T3 | System: switch the phone's theme while the app is open | App follows | Not run |

## Offline cache

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| O1 | Open each module online, then turn on airplane mode and browse | Cached data still shows | Not run |
| O2 | Offline, save a task, a water log and a transaction | Each says you're offline; nothing is queued | Not run |
| O3 | Offline, force-stop and reopen | No Update screen; record whether you stay signed in | Not run |
| O4 | Reconnect | Data refreshes and saving works | Not run |
| O5 | Sign out, sign in as another account | None of the first account's data appears | Not run |

## Date and time pickers

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| P1 | Task sheet: set and change the due date | Android picker opens; the day is saved, also on the web | Not run |
| P2 | Health: log water or a meal for an earlier date and time | Entry lands on that day and time | Not run |
| P3 | Finance: dates on a transaction, an account and in setup | Chosen date is saved | Not run |
| P4 | Health onboarding and settings: date of birth | Old years can be picked; saved correctly | Not run |
| P5 | Reminder settings: change a time | Reminder moves to it | Not run |
| P6 | Cancel a picker | Value is unchanged | Not run |
| P7 | Pick a date near midnight in a non-UTC time zone | No shift by one day | Not run |

## Sign-in paths

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| S1 | Sign up with email | Lands in the app | Not run |
| S2 | Sign in with email; then try a wrong password | Lands in the app; clear error | Not run |
| S3 | Sign in with Google | Browser opens and returns to the app signed in | Not run |
| S4 | Start Google sign-in and close the browser | Stays on sign-in | Not run |
| S5 | Force-stop and reopen while signed in | Still signed in | Not run |
| S6 | Sign out | Sign-in screen; reminders stop | Not run |
| S7 | Delete a throwaway account | Signed out; cannot sign in again | Not run |

## Session revoke

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| R1 | Revoke the phone's session from the web, then use the app | Next request lands on sign-in; cache cleared | Not run |
| R2 | From the phone, sign out one other device | That device is signed out | Not run |
| R3 | From the phone, "Sign out other devices" | Only this phone stays signed in | Not run |

## Reminders (not yet tried on a device)

| Id | Steps | Expected | Result |
| --- | --- | --- | --- |
| N1 | Let a reminder come due with the app closed | It fires | Not run |
| N2 | Reboot the phone before a reminder is due | It still fires | Not run |
| N3 | Tap a notification | Opens the matching screen | Not run |

## Automated checks

Run on 2026-12-18 on a development machine. They do not replace any row above.

| Check | Result |
| --- | --- |
| `npm run lint` | 0 errors, 11 warnings |
| `npm run typecheck` | Pass |
| `npm test` | 160 of 160 pass |
| `npx expo-doctor` | 20 of 20 pass |
| `npx expo export -p android` (JavaScript bundle) | Pass |
| `npx vitest run lib/api` (from the root) | 105 pass, 21 skipped |
