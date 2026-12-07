---
spec: "Health Navigation & Shell"
slug: health-navigation-and-shell
module: health
status: draft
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
app/(workspace)/(health)/layout.tsx              auth + HealthShell
app/(workspace)/(health)/health/page.tsx
app/(workspace)/(health)/health/<metric>/page.tsx
app/(workspace)/(health)/health/settings/page.tsx
components/health/health-shell.tsx
components/health/health-rail.tsx
components/health/health-header.tsx
components/health/health-metric-tabs.tsx
components/health/health-profile-chip.tsx
```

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

- [ ] Read `usePathname()` and derive `isHealth = pathname.startsWith("/health")`.
- [ ] Add the module item with `DropdownMenuGroup` + `DropdownMenuLabel` "Modules".
- [ ] In health mode, the item links back to `/` (the existing personal home redirect) rather than a hard-coded project.
- [ ] Update the trigger's secondary line: `"Health tracker"` when active.
- [ ] Keep the existing `Check` indicator on the active space; the module item is an action, not a selectable space.
- [ ] Change `LayoutDashboard` on the health trigger to `HeartPulse` when `isHealth`.
- [ ] Do not change `SpaceSwitcher`'s props or its use in team layouts; the new item is personal-only, so hide it when `teamId` is set.

**Acceptance criteria**

- [ ] One click switches task tracker ↔ health from the sidebar dropdown.
- [ ] The dropdown still switches Personal ↔ Team correctly.
- [ ] Team layouts never show the Health Tracker item.
- [ ] No full page reload; Next `<Link>` navigation only.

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

- [ ] Read the session with `headers()` + `auth.api.getSession`, mirroring `app/(workspace)/(personal)/settings/page.tsx`.
- [ ] `redirect("/login?redirect=/health")` when there is no session.
- [ ] `export const dynamic = "force-dynamic"` on the layout and all health pages.
- [ ] Load `getHealthProfile()` (spec 3 data helper). If `onboardingCompletedAt` is null and the path is not `/health/onboarding`, `redirect("/health/onboarding")`.
- [ ] Pass `{ user, profile }` into `HealthShell`.
- [ ] Add `metadata` for the module (`title: "Health Tracker"`).
- [ ] Confirm `proxy.ts` already matches `/health` (it does; no change needed).
- [ ] Add `app/(workspace)/(health)/health/loading.tsx` with a health skeleton.

**Acceptance criteria**

- [ ] Signed-out visitors land on `/login`.
- [ ] Signed-in users without a completed profile land on `/health/onboarding`.
- [ ] A completed profile renders `/health` without a redirect loop.
- [ ] Team context cannot leak into health pages (no `teamId` cookie read).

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

- [ ] Create `components/health/health-rail.tsx` (client):
  - items: Dashboard `/health`, Nutrition `/health/calories`, Water `/health/water`, Activity `/health/steps`, Weight `/health/weight`, Settings `/health/settings`
  - active state via `usePathname()`; nutrition is active for all seven nutrition metric routes
  - icons from `lucide-react`; one accent color per domain
  - `aria-label`, `aria-current="page"`, focus-visible ring
- [ ] Create `components/health/health-shell.tsx` (server-safe wrapper) that renders rail + header + `main`.
- [ ] Use `Tooltip` from `components/ui/tooltip` (already provided globally).
- [ ] Add an exit action at the rail bottom: `Link href="/"` labelled "Back to Task Tracker".
- [ ] Render the profile avatar and name in a popover/dropdown with Account settings, theme toggle, and Sign out. Reuse `ModeToggle` and `signOut`.
- [ ] Do **not** import `AppSidebar`, `SidebarProvider`, or `SpaceProvider` into the health shell.

**Acceptance criteria**

- [ ] The health page looks clearly different from the task tracker sidebar at a glance.
- [ ] Active rail item is always correct for nested metric routes.
- [ ] Keyboard users can tab through every rail item and see a tooltip.
- [ ] The rail stays fixed while main content scrolls.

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

- [ ] Breakpoints:
  - `>= 1024px`: floating icon rail as designed.
  - `768–1023px`: rail collapses to 56 px; tooltips remain.
  - `< 768px`: hide the rail; show a fixed bottom bar with Dashboard, Nutrition, Water, Activity, Weight, and a "More" item for Settings.
- [ ] Bottom bar must respect `env(safe-area-inset-bottom)`.
- [ ] Main content gets `pb-24` on mobile so the bar never covers the last card or the "+ Add" button.
- [ ] Move the profile menu to the header on mobile.
- [ ] Use `useIsMobile()` from `hooks/use-mobile.ts` (already exists) instead of ad-hoc media queries.
- [ ] Test 360 px, 390 px, 768 px, 1024 px, and 1440 px widths.

**Acceptance criteria**

- [ ] No horizontal scroll at 360 px.
- [ ] Bottom bar never overlaps a submit button or dialog footer.
- [ ] The active item is visible on mobile without scrolling the bar.
- [ ] Server-rendered pages hydrate without a rail flash.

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

- [ ] Create `components/health/health-header.tsx`:
  - breadcrumb: `Health / <Page>`
  - title + one-line description supplied by each page
  - right side: `HealthRangeFilter`, `AddButton` slot, profile chip
- [ ] Create `components/health/health-metric-tabs.tsx`:
  - Nutrition tabs: Calories, Carbs, Sugar, Protein, Fat, Fiber, Micros
  - Activity tabs: Steps, Workouts
  - horizontal scroll on mobile, active underline in domain accent
  - links preserve the current `?range=`
- [ ] Publish the breadcrumb through the existing `HeaderBreadcrumb` slot only if the health shell reuses `SiteHeader`; otherwise render it in the health header. Pick one and document it (recommended: render inside `HealthHeader`, no `HeaderSlotsProvider`).
- [ ] Keep the range filter state in the URL, not local state, so tabs and back/forward work.

**Acceptance criteria**

- [ ] Range selection survives switching between nutrition tabs.
- [ ] Browser back restores the previous range.
- [ ] Every page has exactly one `<h1>`.
- [ ] Tab bar has `role="tablist"` semantics or accessible link labels.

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

- [ ] Profile menu in the health rail: avatar, name, email, Account settings (`/settings`), theme toggle, sign out.
- [ ] Notification bell with unread count in the health header (reuse `HeaderNotificationBell` or `NotificationBell`).
- [ ] Version badge accessible from the health rail (reuse `VersionBadgeButton`) or the profile menu.
- [ ] Expose the current module in the profile menu so the user always knows where they are.
- [ ] Unread count is fetched in the health layout via `getUnreadNotificationCount()`.
- [ ] Do not fetch recent chats or teams in the health layout; keep the payload small.

**Acceptance criteria**

- [ ] Sign out from health returns to `/login`.
- [ ] Theme toggle works and persists across modules.
- [ ] Notification panel opens and marks items read as it does in the task tracker.
- [ ] No duplicate notification subscriptions/requests from both shells (only one shell is mounted at a time).

**Validation / edge cases**

- Health pages must not render the chat widget, project search, or recent chats.
- If the version dialog is mounted twice in dev, confirm it is only in the health rail.

## 4. Out of scope

- Health data queries and cards (spec 8).
- The food import screen internals (spec 4).
- Profile fields and target formulas (spec 3).
- Reworking the task tracker sidebar.

## 5. Definition of done

- [ ] Health entry/exit works from the profile dropdown in both directions.
- [ ] `/health` renders inside `HealthShell` with no task-tracker sidebar.
- [ ] All routes in section 2 exist and are guarded.
- [ ] Desktop rail, tablet rail, and mobile bottom bar verified.
- [ ] Keyboard and screen-reader pass for the rail and tabs.
- [ ] No regression in personal or team task-tracker navigation.
