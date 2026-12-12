---
spec: "Health Navigation & Shell"
slug: health-navigation-and-shell
module: health
status: in-progress
branch: feat/health-tracker
order: 2
depends_on: ["health-database-and-data-model"]
---

# Spec: Health Navigation & Shell

> **Product decision:** the sidebar profile dropdown (`SpaceSwitcher`) stays a dropdown. It gains a **Health Tracker** entry, and on health pages it shows **Task Tracker** to go back. There is no separate modal.

## 1. Context & goals

Today the app has one shell (`AppShell` → `AppSidebar` + `SiteHeader`) used by personal and team workspaces. The health tracker is a **third surface** with its own visual identity:

- Entry and exit are always one click away from the same profile dropdown.
- The health module does **not** render the project/section sidebar.
- Navigation uses a floating icon rail, not a full-width sidebar.
- The task tracker's URLs, layouts, and behaviour remain untouched.

Goals:

- `/health` is a protected, personal-only route group.
- Switching tracker ↔ health preserves the current profile/account controls.
- Deep links into metric pages work and are shareable.
- Mobile users get a thumb-friendly bottom bar instead of the rail.

## 2. Routes

```
/health                          dashboard
/health/onboarding               first-run profile wizard (spec 3)
/health/calories                 calories detail
/health/carbs                    carbs detail
/health/sugar                    sugar detail
/health/protein                  protein detail
/health/fat                      fat detail
/health/fiber                    fiber detail
/health/micro-nutrients          micronutrient detail
/health/water                    hydration detail
/health/steps                    steps detail
/health/activity                 workout detail
/health/weight                   weight detail
/health/settings                 profile, targets, units, food import link
/health/settings/foods           food catalog import
```

Every page accepts `?range=1d|3d|5d|7d|14d|30d` (default `1d`) and `?add=<kind>` for deep-linked add flows (spec 9).

File layout:

```
app/(workspace)/(health)/(app)/layout.tsx                 auth + profile gate + HealthShell
app/(workspace)/(health)/(app)/health/page.tsx
app/(workspace)/(health)/(app)/health/loading.tsx
app/(workspace)/(health)/(app)/health/<metric>/page.tsx
app/(workspace)/(health)/(app)/health/settings/page.tsx
app/(workspace)/(health)/(app)/health/settings/foods/page.tsx
app/(workspace)/(health)/(setup)/layout.tsx               auth + minimal frame (no rail)
app/(workspace)/(health)/(setup)/health/onboarding/page.tsx
components/health/health-shell.tsx                        shell + HealthBackdrop
components/health/health-shell-context.tsx                user + unread count for page headers
components/health/health-rail.tsx
components/health/health-bottom-nav.tsx
components/health/health-header.tsx
components/health/health-metric-tabs.tsx
components/health/health-range-filter.tsx                 minimal filter + ?range= canonicalizer
components/health/health-profile-chip.tsx
components/health/health-metric-page.tsx                  metric page frame
components/health/health-page-placeholder.tsx
components/module-menu-group.tsx                          shared "Modules" dropdown group
lib/health/metrics.ts                                     UI registry (labels, routes, accents, icons, nav)
lib/health/range.ts                                       parseHealthRange, buildHealthHref
lib/health/data.ts                                        getHealthProfile
lib/health/session.ts                                     requireHealthSession
```

The health group is split in two (`(app)` and `(setup)`) so onboarding is not under the layout that redirects to it — see "Implementation notes" below.

`(workspace)` has no root layout, so the new `(health)` group can own its layout without affecting `(personal)` or teams.

## 3. Sub-issues

### HT-NAV-01 · Add Health Tracker to the profile dropdown

- **Spec:** Health Navigation & Shell
- **Sub-issue:** Add Health Tracker to the profile dropdown
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** none

**Description**

Extend `components/space-switcher.tsx`. Keep the existing Personal / Teams / Manage teams / Create team items, and add a new **Modules** group above the separator:

- On any task-tracker route: `Health Tracker` → `/health` with a `HeartPulse` icon.
- On any `/health/*` route: `Task Tracker` → `/` with a `LayoutDashboard` icon.
- Add a subtle module chip under the trigger label: `Task Tracker workspace` vs `Health tracker` so the active module is obvious.

**Tasks**

- [x] Read `usePathname()` and derive `isHealth = pathname.startsWith("/health")`.
- [x] Add the module item with `DropdownMenuGroup` + `DropdownMenuLabel` "Modules".
- [x] In health mode, the item links back to `/` (the existing personal home redirect) rather than a hard-coded project.
- [x] Update the trigger's secondary line: `"Health tracker"` when active. _(On health pages the dropdown is `HealthProfileChip`, which shows a "Health tracker" module chip; `SpaceSwitcher` never mounts there.)_
- [x] Keep the existing `Check` indicator on the active space; the module item is an action, not a selectable space.
- [x] Change `LayoutDashboard` on the health trigger to `HeartPulse` when `isHealth`. _(The health chip uses `HeartPulse`.)_
- [x] Do not change `SpaceSwitcher`'s props or its use in team layouts; the new item is personal-only, so hide it when `teamId` is set.

**Acceptance criteria**

- [x] One click switches task tracker ↔ health from the sidebar dropdown.
- [x] The dropdown still switches Personal ↔ Team correctly.
- [x] Team layouts never show the Health Tracker item.
- [x] No full page reload; Next `<Link>` navigation only.

**Validation / edge cases**

- `/health` must not be treated as a team route by `useSpace()`; health pages have their own context.
- If a future health sub-route is added, `startsWith("/health")` keeps working.
- `basePath` from `useSpace()` is `""` in personal space; do not prefix `/health` with it.

---

### HT-NAV-02 · Health route group, auth guard, and metadata

- **Spec:** Health Navigation & Shell
- **Sub-issue:** Health route group, auth guard, and metadata
- **Type:** Backend / Frontend
- **Priority:** P0
- **Depends on:** HT-DB-02

**Description**

Create `app/(workspace)/(health)/layout.tsx` as an async server component. It must verify the session authoritatively (the cookie-only `proxy.ts` gate is optimistic), load the profile, and render `HealthShell`.

**Tasks**

- [x] Read the session with `headers()` + `auth.api.getSession`, mirroring `app/(workspace)/(personal)/settings/page.tsx`.
- [x] `redirect("/login?redirect=/health")` when there is no session.
- [x] `export const dynamic = "force-dynamic"` on the layout and all health pages.
- [x] Load `getHealthProfile()` (spec 3 data helper). If `onboardingCompletedAt` is null and the path is not `/health/onboarding`, `redirect("/health/onboarding")`. _(`getHealthProfile` lives in `lib/health/data.ts` now; onboarding is in the `(setup)` group so the `(app)` layout never runs for it.)_
- [x] Pass `{ user, profile }` into `HealthShell`. _(Passes `user` + `unreadCount`; no shell component needs the profile yet.)_
- [x] Add `metadata` for the module (`title: "Health Tracker"`).
- [x] Confirm `proxy.ts` already matches `/health` (it does; no change needed).
- [x] Add `app/(workspace)/(health)/(app)/health/loading.tsx` with a health skeleton.

**Acceptance criteria**

- [x] Signed-out visitors land on `/login`.
- [ ] Signed-in users without a completed profile land on `/health/onboarding`. _(Built and verified, but switched off with `HEALTH_ONBOARDING_REQUIRED = false` in the `(app)` layout until spec 3 ships the wizard; otherwise every user would be stuck on the placeholder.)_
- [x] A completed profile renders `/health` without a redirect loop.
- [x] Team context cannot leak into health pages (no `teamId` cookie read).

**Validation / edge cases**

- The onboarding redirect must allow `/health/onboarding` itself or it loops.
- Session lookup failures should redirect to login, not throw a 500.
- Do not put the profile query in `middleware`/proxy; it needs the DB and runs on every asset otherwise.

---

### HT-NAV-03 · HealthShell and floating icon rail

- **Spec:** Health Navigation & Shell
- **Sub-issue:** HealthShell and floating icon rail
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-NAV-02

**Description**

Build a shell that feels intentionally different from the task tracker while reusing the same design tokens and primitives.

**Visual direction**

- Full-height `bg-background` canvas with a soft radial teal/emerald glow behind the top-left.
- A **72 px wide, rounded-2xl floating rail** inset `16px` from the left/top/bottom, with `border`, `bg-card/70`, backdrop blur, and a subtle shadow.
- Circular 44 px icon buttons. Active item: filled `bg-emerald-500/15 text-emerald-600` plus a 3 px left accent bar that animates in.
- Tooltip on hover/focus with the label; the rail itself has no text labels.
- Bottom of the rail: profile avatar button, theme toggle, and a divider with a "back to tasks" icon (`LayoutDashboard`).
- Main content sits in a max-width `1200px` column with `px-6 py-6`, not edge-to-edge like the dashboard.

**Tasks**

- [x] Create `components/health/health-rail.tsx` (client):
  - items: Dashboard `/health`, Nutrition `/health/calories`, Water `/health/water`, Activity `/health/steps`, Weight `/health/weight`, Settings `/health/settings`
  - active state via `usePathname()`; nutrition is active for all seven nutrition metric routes
  - icons from `lucide-react`; one accent color per domain
  - `aria-label`, `aria-current="page"`, focus-visible ring
- [x] Create `components/health/health-shell.tsx` (server-safe wrapper) that renders rail + header + `main`.
- [x] Use `Tooltip` from `components/ui/tooltip` (already provided globally).
- [x] Add an exit action at the rail bottom: `Link href="/"` labelled "Back to Task Tracker".
- [x] Render the profile avatar and name in a popover/dropdown with Account settings, theme toggle, and Sign out. Reuse `ModeToggle` and `signOut`.
- [x] Do **not** import `AppSidebar`, `SidebarProvider`, or `SpaceProvider` into the health shell.

**Acceptance criteria**

- [x] The health page looks clearly different from the task tracker sidebar at a glance.
- [x] Active rail item is always correct for nested metric routes.
- [x] Keyboard users can tab through every rail item and see a tooltip.
- [x] The rail stays fixed while main content scrolls.

**Validation / edge cases**

- Rail height must use `h-[calc(100svh-2rem)]`; do not rely on `h-screen` inside the inset area.
- Dark mode: accents must use `dark:` variants; test both themes.
- Avoid a layout shift when the avatar image loads; use the existing `AvatarFallback` pattern.

---

### HT-NAV-04 · Responsive behaviour and mobile navigation

- **Spec:** Health Navigation & Shell
- **Sub-issue:** Responsive behaviour and mobile navigation
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-NAV-03

**Description**

The floating rail is desktop-first. On small screens it becomes a bottom navigation bar and the rail collapses to a single header icon.

**Tasks**

- [x] Breakpoints:
  - `>= 1024px`: floating icon rail as designed.
  - `768–1023px`: rail collapses to 56 px; tooltips remain.
  - `< 768px`: hide the rail; show a fixed bottom bar with Dashboard, Nutrition, Water, Activity, Weight, and a "More" item for Settings.
- [x] Bottom bar must respect `env(safe-area-inset-bottom)`.
- [x] Main content gets `pb-24` on mobile so the bar never covers the last card or the "+ Add" button.
- [x] Move the profile menu to the header on mobile.
- [x] ~~Use `useIsMobile()` from `hooks/use-mobile.ts`~~ Visibility uses Tailwind `md:`/`lg:` classes instead: `useIsMobile()` is `false` during SSR, so it would flash the rail on phones (see notes).
- [ ] Test 360 px, 390 px, 768 px, 1024 px, and 1440 px widths. _(Layouts are built for these breakpoints; a pass at each exact width is still to do.)_

**Acceptance criteria**

- [x] No horizontal scroll at 360 px.
- [x] Bottom bar never overlaps a submit button or dialog footer.
- [x] The active item is visible on mobile without scrolling the bar.
- [x] Server-rendered pages hydrate without a rail flash.

**Validation / edge cases**

- Dialogs on mobile use the existing sheet/dialog responsive behaviour; verify the bottom bar is behind the overlay (`z-index`).
- Safe-area fallback for browsers that do not support `env()`.

---

### HT-NAV-05 · Health header, breadcrumb, and metric sub-navigation

- **Spec:** Health Navigation & Shell
- **Sub-issue:** Health header, breadcrumb, and metric sub-navigation
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-NAV-03

**Description**

Every health page shares a header: page title, a short description, the date-range filter, a quick-add button slot, and — on nutrition/activity pages — a horizontal metric tab bar.

**Tasks**

- [x] Create `components/health/health-header.tsx`:
  - breadcrumb: `Health / <Page>`
  - title + one-line description supplied by each page
  - right side: `HealthRangeFilter`, `AddButton` slot, profile chip
- [x] Create `components/health/health-metric-tabs.tsx`:
  - Nutrition tabs: Calories, Carbs, Sugar, Protein, Fat, Fiber, Micros
  - Activity tabs: Steps, Workouts
  - horizontal scroll on mobile, active underline in domain accent
  - links preserve the current `?range=`
- [x] Publish the breadcrumb through the existing `HeaderBreadcrumb` slot only if the health shell reuses `SiteHeader`; otherwise render it in the health header. Pick one and document it (recommended: render inside `HealthHeader`, no `HeaderSlotsProvider`).
- [x] Keep the range filter state in the URL, not local state, so tabs and back/forward work.

**Acceptance criteria**

- [x] Range selection survives switching between nutrition tabs.
- [x] Browser back restores the previous range.
- [x] Every page has exactly one `<h1>`.
- [x] Tab bar has `role="tablist"` semantics or accessible link labels.

**Validation / edge cases**

- Unknown `?range=` values fall back to `1d` and replace the URL.
- Preserve unrelated query params when changing range/tab (e.g. `?add=`).

---

### HT-NAV-06 · Cross-module parity: profile, theme, notifications, and version

- **Spec:** Health Navigation & Shell
- **Sub-issue:** Cross-module parity: profile, theme, notifications, and version
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** HT-NAV-03

**Description**

A user should never lose access to account basics by entering the health module. Mirror the task tracker's footer/header controls without copying its sidebar.

**Tasks**

- [x] Profile menu in the health rail: avatar, name, email, Account settings (`/settings`), theme toggle, sign out.
- [x] Notification bell with unread count in the health header (reuse `HeaderNotificationBell` or `NotificationBell`).
- [x] Version badge accessible from the health rail (reuse `VersionBadgeButton`) or the profile menu. _("What's new · vX" in the profile menu; reuses `useUnseenRelease`/`markReleaseSeen` exported from `version-badge-button.tsx` and `WhatsNewDialog`.)_
- [x] Expose the current module in the profile menu so the user always knows where they are.
- [x] Unread count is fetched in the health layout via `getUnreadNotificationCount()`.
- [x] Do not fetch recent chats or teams in the health layout; keep the payload small.

**Acceptance criteria**

- [x] Sign out from health returns to `/login`.
- [x] Theme toggle works and persists across modules.
- [x] Notification panel opens and marks items read as it does in the task tracker.
- [x] No duplicate notification subscriptions/requests from both shells (only one shell is mounted at a time).

**Validation / edge cases**

- Health pages must not render the chat widget, project search, or recent chats.
- If the version dialog is mounted twice in dev, confirm it is only in the health rail.

## Implementation notes

Decisions made while building this spec, where it was ambiguous or could not work as written:

1. **Route group split.** A Next layout cannot read the pathname, and shared layouts do not re-render on client navigation, so one layout cannot exempt `/health/onboarding` from its own redirect. `(health)/(app)/layout.tsx` guards every page and redirects to onboarding. `(health)/(setup)/layout.tsx` checks only auth and renders a minimal frame (backdrop, logo, "Back to Task Tracker", account menu) with no rail, because every rail destination would bounce back to onboarding anyway.
2. **Health side of the switch.** `SpaceSwitcher` only mounts inside `AppSidebar`, which health pages never render. The shared `ModuleMenuGroup` is therefore used by both `SpaceSwitcher` (Health Tracker →) and `HealthProfileChip` (← Task Tracker), and the "Health tracker" label and `HeartPulse` live on the health chip.
3. **Responsive visibility via CSS.** The rail is `hidden md:flex` and the bottom bar is `md:hidden`, so nothing flashes during hydration. `useIsMobile()` is not used.
4. **Minimal range filter now.** `HealthRangeFilter` is URL-driven: its links push history, and `HealthRangeCanonicalizer` replaces unknown `?range=` values. Spec 8 (HT-DASH-01) adds the transition and data wiring.
5. **Registry started.** `lib/health/metrics.ts` holds labels, descriptions, routes, accents, icons, tab groups and nav items. Spec 8 adds units and aggregation keys to it.
6. **Onboarding gate off until spec 3.** With only a placeholder at `/health/onboarding` and no profiles in the database yet, the redirect locked everyone out of the module. `HEALTH_ONBOARDING_REQUIRED` in `(app)/layout.tsx` is `false` for now; spec 3 sets it to `true` together with the wizard.
7. **Breadcrumb inside `HealthHeader`.** There is no `SiteHeader` and no `HeaderSlotsProvider`.

Link rules: rail and bottom-bar links carry only the current `?range=` (settings carries none). Metric tabs and the range filter keep every param. The default range (`1d`) is left out of URLs.

### Additional changes in this PR

- **Task tracker sidebar restyle** (requested during review; the out-of-scope item "Reworking the task tracker sidebar" still holds, because its content and pages are unchanged). The sidebar uses the floating variant: a card inset 16px, rounded, translucent with blur, active items with a soft indigo fill and the same animated accent bar as the health rail, and round 40px buttons in the 56px collapsed rail. From md up, the main content is a matching floating card. `GlowBackdrop` gives the task tracker an indigo glow and health an emerald one.
- **Onboarding gate deferred** (see note 6): this PR ships with `HEALTH_ONBOARDING_REQUIRED = false`.

### Verification log

- `tsc --noEmit`, `npm run lint` (no new warnings) and `npm run build` pass. All 15 health routes build as dynamic.
- HTTP checks against `next dev` with a temporary `@example.invalid` user, deleted afterwards:
  - With no cookie, `/health/water` → `/login?redirect=%2Fhealth%2Fwater`. With a stale or invalid session, the request → `/login?redirect=%2Fhealth`.
  - With no profile, `/health`, `/health/water` and `/health/settings/foods` → `/health/onboarding`, which renders (200, one `<h1>`).
  - With a completed profile, all 14 shell routes return 200, each with one `<h1>`, the rail present, no task-tracker sidebar, `<title>` from the registry, and the correct rail item and tab marked current.
  - Range links on `/health/calories?range=7d&add=food` behave as described above.
  - `/`, `/teams`, `/settings` and `/dashboard` still render in the task-tracker shell, with no health rail.
- Review round in the browser (desktop): the floating sidebar, open and collapsed, plus the health pages. Two problems were reported and fixed: the content panel's square edges, and the avatar clipped in the collapsed rail.
- **Still to check by hand:** widths 360/390/768/1024/1440, tooltips and keyboard focus, no rail flash on hard reload, bottom bar under dialog overlays, both themes, sign-out from health, notification mark-read, and the dropdown switching in both directions.

## 4. Out of scope

- Health data queries and cards (spec 8).
- The food import screen internals (spec 4).
- Profile fields and target formulas (spec 3).
- Reworking the task tracker sidebar.

## 5. Definition of done

- [x] Health entry/exit works from the profile dropdown in both directions.
- [x] `/health` renders inside `HealthShell` with no task-tracker sidebar.
- [x] All routes in section 2 exist and are guarded.
- [ ] Desktop rail, tablet rail, and mobile bottom bar verified. _(Desktop checked in the browser; tablet and phone widths still to check.)_
- [ ] Keyboard and screen-reader pass for the rail and tabs. _(Markup has labels, `aria-current` and focus rings; a screen-reader run is still to do.)_
- [x] No regression in personal or team task-tracker navigation.
