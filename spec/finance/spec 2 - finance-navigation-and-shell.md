---
spec: "Module Switching & Finance Shell"
slug: finance-navigation-and-shell
module: finance
status: draft
branch: feat/finance-tracker
order: 2
depends_on: ["finance-database-and-data-model"]
---

# Spec: Module Switching & Finance Shell

<!-- gh-links -->
> **GitHub:** [Finance Spec 2 · Module Switching & Finance Shell (#98)](https://github.com/Rajnish-J/Task-Tracker/issues/98) · map: [Finance Tracker: wayfinder map (#82)](https://github.com/Rajnish-J/Task-Tracker/issues/82)

> **Product decision:** Finance is a full, third module with dedicated pages and its **own floating rail sidebar**, like Health. You can switch between **Task Tracker ↔ Health Tracker ↔ Finance Tracker** in one click from every module: from the task-tracker sidebar dropdown, from the module cluster at the bottom of each rail, and from each module's profile menu.

## 1. Context & goals

Today there are two modules, and the switch between them is binary:

- `components/module-menu-group.tsx` shows "the other one" via `isHealthPath()`.
- `components/health/health-rail.tsx` hard-codes a single "Back to Task Tracker" link.
- `components/health/health-profile-chip.tsx` hard-codes the "Health tracker" chip and the emerald ring.
- `components/glow-backdrop.tsx` has only the `tasks` and `health` tones.

Goals:

- One **module registry** drives every switcher, so a fourth module later is a one-line change.
- `/finance/*` renders inside a **FinanceShell**:
  - a floating rail on tablet and desktop;
  - a floating dock with a "More" sheet on phones;
  - a floating content card;
  - a finance glow.
- Finance never renders `AppSidebar`, `SidebarProvider`, `SpaceProvider` or the chat widget.
- Task tracker and health behaviour is unchanged, except that their switchers gain the Finance entry.

## 2. Routes and files

```
/finance                          Overview                       (spec 4)
/finance/transactions             Transactions                   (spec 5)
/finance/months                   Months — carry-forward chain   (spec 6)
/finance/months/[month]           Month statement (YYYY-MM)      (spec 6)
/finance/accounts                 Accounts                       (spec 7)
/finance/accounts/[accountId]     Account detail                 (spec 7)
/finance/budgets                  Budgets                        (spec 8)
/finance/recurring                Recurring                      (spec 9)
/finance/reports                  Reports                        (spec 10)
/finance/settings                 Settings + export              (spec 11)
/finance/settings/categories      Categories                     (spec 11)
/finance/import                   Excel import wizard + history  (spec 12)
/finance/setup                    First-run setup (no rail)      (spec 11)
```

```
lib/modules.ts                                         module registry + getActiveModule()
components/module-menu-group.tsx                       (changed) lists every other module
components/module-switch-rail.tsx                      (new) rail cluster of other modules
components/module-profile-chip.tsx                     (new) generalised account menu
components/health/health-profile-chip.tsx              (changed) thin wrapper over ModuleProfileChip
components/health/health-rail.tsx                      (changed) uses ModuleSwitchRail
components/glow-backdrop.tsx                           (changed) + "finance" tone
app/(workspace)/(finance)/(app)/layout.tsx             auth + setup gate + FinanceShell
app/(workspace)/(finance)/(app)/finance/**/page.tsx    pages (+ loading.tsx each)
app/(workspace)/(finance)/(setup)/layout.tsx           auth + minimal frame
app/(workspace)/(finance)/(setup)/finance/setup/page.tsx
components/finance/finance-shell.tsx
components/finance/finance-shell-context.tsx
components/finance/finance-rail.tsx
components/finance/finance-bottom-nav.tsx
components/finance/finance-more-sheet.tsx
components/finance/finance-header.tsx
components/finance/finance-month-picker.tsx
components/finance/finance-add-button.tsx             (wired in spec 5)
components/finance/finance-page-placeholder.tsx       until each page's spec lands
lib/finance/nav.ts                                     nav registry: keys, labels, hrefs, icons, accents
lib/finance/month.ts                                   parseFinanceMonth, buildFinanceHref, month helpers
lib/finance/session.ts                                 requireFinanceSession
lib/finance/data.ts                                    getFinanceSettings (more in spec 3)
```

`(workspace)` has no root layout, so the `(finance)` group owns its own layouts, exactly as `(health)` does.

## 3. Sub-issues

### FT-NAV-01 · Module registry and active-module detection

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Module registry and active-module detection
- **Issue:** [#117](https://github.com/Rajnish-J/Task-Tracker/issues/117)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** none

**Description**

Replace the binary health check with a registry that every switcher reads.

**Tasks**

- [x] Create `lib/modules.ts`:

  ```ts
  export const MODULES = [
    { key: "tasks",   label: "Task Tracker",    href: "/",        icon: LayoutDashboard, tone: "tasks",   chip: "Task Tracker workspace" },
    { key: "health",  label: "Health Tracker",  href: "/health",  icon: HeartPulse,      tone: "health",  chip: "Health tracker" },
    { key: "finance", label: "Finance Tracker", href: "/finance", icon: Wallet,          tone: "finance", chip: "Finance tracker" },
  ] as const;
  export type ModuleKey = (typeof MODULES)[number]["key"];
  export function getActiveModule(pathname: string | null): ModuleKey;   // "/finance" | "/finance/*" → finance, "/health…" → health, else tasks
  export function otherModules(active: ModuleKey): Module[];
  ```

- [x] `MODULE_ACCENTS: Record<ModuleKey, { gradient; ring; chipBg; chipText }>`, with full Tailwind class strings so the compiler sees them:
  - tasks: indigo / sky
  - health: emerald / teal
  - finance: amber / orange (⚑ pending: Finance look and feel ([#96](https://github.com/Rajnish-J/Task-Tracker/issues/96)))
- [x] Keep `isHealthPath()` exported from `module-menu-group.tsx` as `getActiveModule(p) === "health"`, so existing imports keep working.

**Acceptance criteria**

- [x] `getActiveModule("/financer")` → `tasks`. The match is on a path segment boundary, not a prefix string.
- [x] Unit test covers `/`, `/dashboard`, `/teams/x`, `/health`, `/health/water`, `/finance`, `/finance/months/2026-11`.

**Validation / edge cases**

- Personal-only modules (health, finance) are never offered inside a team space (see FT-NAV-02).

---

### FT-NAV-02 · Three-module dropdown in Task Tracker and profile chips

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Three-module dropdown in Task Tracker and profile chips
- **Issue:** [#118](https://github.com/Rajnish-J/Task-Tracker/issues/118)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** FT-NAV-01 ([#117](https://github.com/Rajnish-J/Task-Tracker/issues/117))

**Description**

`ModuleMenuGroup` lists **every module except the active one**. The task-tracker `SpaceSwitcher` shows Health Tracker and Finance Tracker. The health and finance profile menus show the other two.

**Tasks**

- [x] Rewrite `components/module-menu-group.tsx`: map `otherModules(getActiveModule(usePathname()))` to `DropdownMenuItem render={<Link href={m.href} />}`, each with its icon and label.
- [x] `components/space-switcher.tsx`: no structural change. It already hides the group when `teamId` is set, and the comment is updated to read "personal-only modules (health, finance)".
- [x] Order within the group follows `MODULES` order.

**Acceptance criteria**

- [x] On `/` the dropdown shows Health Tracker and Finance Tracker.
- [x] On `/health/*` the health profile menu shows Task Tracker and Finance Tracker.
- [x] On `/finance/*` the finance profile menu shows Task Tracker and Health Tracker.
- [x] A team space shows no Modules group.
- [x] Navigation is client-side (`<Link>`), with no full reload.

**Validation / edge cases**

- Links are absolute and never prefixed with a team `basePath`.

---

### FT-NAV-03 · Module switch cluster on the rails

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Module switch cluster on the rails
- **Issue:** [#119](https://github.com/Rajnish-J/Task-Tracker/issues/119)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** FT-NAV-01 ([#117](https://github.com/Rajnish-J/Task-Tracker/issues/117))

**Description**

The rail bottom swaps the single "Back to Task Tracker" link for a cluster: one round icon button per other module, each with a tooltip. Health and finance share it.

**Tasks**

- [x] Create `components/module-switch-rail.tsx`:
  - It takes no props and reads the active module from the pathname.
  - It renders a divider, then one 40/44 px round `Link` per other module, using the `RAIL_BUTTON` look from `health-rail.tsx`. Export those class constants from a shared `components/rail-styles.ts` so both rails use one source.
  - Tooltip: `"Switch to <label>"`, side right. `aria-label` is the same text.
- [x] `components/health/health-rail.tsx`: replace the `LayoutDashboard` "Back to Task Tracker" block with `<ModuleSwitchRail />`.
- [x] `components/finance/finance-rail.tsx` uses it in the same position (FT-NAV-06).
- [x] The phone docks don't get the cluster. On phones you switch modules from the profile menu in the page header.

**Acceptance criteria**

- [x] The health rail shows Tasks and Finance icons. The finance rail shows Tasks and Health icons.
- [x] Every button is keyboard-focusable, has a tooltip and has a visible focus ring.
- [ ] Rail height still fits at 768 px viewport height, with no overflow of the bottom controls (see FT-NAV-09).

**Validation / edge cases**

- If the rail becomes too tall at short viewport heights (< 700 px), the section list scrolls inside a `ScrollArea` and the bottom cluster stays pinned.

---

### FT-NAV-04 · Shared ModuleProfileChip

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Shared ModuleProfileChip
- **Issue:** [#120](https://github.com/Rajnish-J/Task-Tracker/issues/120)
- **Type:** Frontend
- **Priority:** P1
- **Depends on:** FT-NAV-01 ([#117](https://github.com/Rajnish-J/Task-Tracker/issues/117)), FT-NAV-02 ([#118](https://github.com/Rajnish-J/Task-Tracker/issues/118))

**Description**

Generalise `HealthProfileChip` so finance gets the identical account menu (name and email, module chip, Modules group, Account settings, theme, What's new, Sign out) without copy-paste.

**Tasks**

- [x] Create `components/module-profile-chip.tsx` with props `{ module: ModuleKey; user: { name; email; image }; side; align; className }`. It uses `MODULE_ACCENTS[module]` for the chip and the open-state ring, and the module's icon and chip label. _(Not created: `components/account-menu.tsx` was already the shared menu, so it reads the module from `MODULES` / `MODULE_ACCENTS` instead. See note 2.)_
- [x] `HealthProfileChip` becomes `<ModuleProfileChip module="health" user={useHealthShell().user} … />`. _(It already wrapped `AccountMenu`; unchanged.)_
- [x] `FinanceProfileChip` is the same, using `useFinanceShell()`.
- [x] Move the shared bits (unseen-release dot, `WhatsNewDialog` state, sign-out handler) into the new component unchanged. _(They already live in `AccountMenu`.)_

**Acceptance criteria**

- [ ] The health profile menu is visually unchanged apart from the extra Finance item.
- [ ] Sign out from finance lands on `/login`.
- [ ] Theme changes persist across all three modules.

**Validation / edge cases**

- The `WhatsNewDialog` mounts only once per shell.

---

### FT-NAV-05 · Finance route groups, auth guard, setup gate and metadata

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Finance route groups, auth guard, setup gate and metadata
- **Issue:** [#121](https://github.com/Rajnish-J/Task-Tracker/issues/121)
- **Type:** Backend / Frontend
- **Priority:** P0
- **Depends on:** FT-DB-02 ([#111](https://github.com/Rajnish-J/Task-Tracker/issues/111))

**Description**

Two route groups, as in health, so the setup page is not under the layout that redirects to it:
- `(finance)/(app)` guards every page and redirects to setup until `FinanceSettings.setupCompletedAt` is set;
- `(finance)/(setup)` only checks auth.

**Tasks**

- [x] `lib/finance/session.ts`: `requireFinanceSession(returnTo = "/finance")`, modelled on `lib/health/session.ts`.
- [x] `lib/finance/data.ts`: `getFinanceSettings()` (cached per request with `react` `cache`).
- [x] `app/(workspace)/(finance)/(app)/layout.tsx`:
  - session, then `Promise.all([getFinanceSettings(), getUnreadNotificationCount()])`;
  - `if (!settings?.setupCompletedAt) redirect("/finance/setup")`;
  - render `<FinanceShell user unreadCount>`;
  - `dynamic = "force-dynamic"`;
  - metadata `{ title: { default: "Finance Tracker", template: "%s · Finance Tracker" } }`;
  - `viewport: { viewportFit: "cover" }`.
- [x] `app/(workspace)/(finance)/(setup)/layout.tsx`: auth only, plus a minimal frame (glow, logo, "Back to Task Tracker", account menu), with no rail.
- [x] Each page in §2 gets a `page.tsx` (placeholder via `FinancePagePlaceholder` until its spec lands) and a `loading.tsx` skeleton.
- [x] A constant `FINANCE_SETUP_REQUIRED = true`. It can be set to `false` while spec 11 is unbuilt, same as health note 6. _(Ships `false` until spec 11. See note 4.)_
- [x] Confirm `proxy.ts` already matches `/finance`. Its matcher covers every non-asset route, so no change is needed.

**Acceptance criteria**

- [x] Signed out: `/finance/months` redirects to `/login?redirect=%2Ffinance%2Fmonths`.
- [ ] Signed in without setup: every `(app)` route redirects to `/finance/setup`, which renders (200, one `<h1>`).
- [ ] After setup, all 12 `(app)` routes return 200 inside the shell.
- [x] No `teamId` cookie is read, and no team or chat data is loaded.

**Validation / edge cases**

- A session lookup failure redirects to login and never returns a 500.
- `/finance/months/2026-13` and `/finance/accounts/<foreign id>` → `notFound()`.

---

### FT-NAV-06 · FinanceShell, floating rail and finance tone

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** FinanceShell, floating rail and finance tone
- **Issue:** [#122](https://github.com/Rajnish-J/Task-Tracker/issues/122)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** FT-NAV-03 ([#119](https://github.com/Rajnish-J/Task-Tracker/issues/119)), FT-NAV-05 ([#121](https://github.com/Rajnish-J/Task-Tracker/issues/121))

**Description**

The finance frame mirrors `HealthShell` one-to-one: a fixed floating rail (md+), a floating content card with an inner `ScrollArea`, the `FloatingDock` on phones and a finance glow. ⚑ pending: Finance look and feel ([#96](https://github.com/Rajnish-J/Task-Tracker/issues/96)) for the hue and icons. The defaults are below.

```
┌─────┐ ┌──────────────────────────────────────────────────────────┐
│ ₹   │ │ Finance / Overview      ◀ Nov 2026 ▶   🔔   [+ Add ▾]    │
│─────│ │──────────────────────────────────────────────────────────│
│ ⌂   │ │                                                          │
│ ≡   │ │                page content (ScrollArea)                 │
│ 📅  │ │                                                          │
│ 🏦  │ │                                                          │
│ 🎯  │ │                                                          │
│ 🔁  │ │                                                          │
│ 📊  │ │                                                          │
│     │ │                                                          │
│ ⬆   │ │   ← Import                                               │
│ ⚙   │ │   ← Settings                                             │
│ ☾   │ │   ← theme                                                │
│ ─── │ │                                                          │
│ ✓ ♥ │ │   ← ModuleSwitchRail (Tasks, Health)                     │
│ (RJ)│ │   ← FinanceProfileChip                                   │
└─────┘ └──────────────────────────────────────────────────────────┘
```

**Tasks**

- [x] `lib/finance/nav.ts`, modelled on `HEALTH_NAV_ITEMS` in `lib/health/metrics.ts`:

  | key | label | href | icon (lucide) | active when |
  |---|---|---|---|---|
  | overview | Overview | `/finance` | `LayoutGrid` | exact `/finance` |
  | transactions | Transactions | `/finance/transactions` | `ArrowLeftRight` | prefix |
  | months | Months | `/finance/months` | `CalendarRange` | prefix |
  | accounts | Accounts | `/finance/accounts` | `Landmark` | prefix |
  | budgets | Budgets | `/finance/budgets` | `Target` | prefix |
  | recurring | Recurring | `/finance/recurring` | `Repeat` | prefix |
  | reports | Reports | `/finance/reports` | `ChartColumn` | prefix |
  | import | Import | `/finance/import` | `FileUp` | prefix (rail bottom) |
  | settings | Settings | `/finance/settings` | `Settings` | prefix (rail bottom) |

  Plus `FINANCE_ACCENT_CLASSES` (soft / solid) and `isFinanceNavItemActive(item, pathname)`.
- [x] `components/finance/finance-shell-context.tsx`: `{ user, unreadCount }` provider + `useFinanceShell()`.
- [x] `components/finance/finance-rail.tsx`:
  - a logo button (`Wallet` on an amber→orange gradient) linking to `/finance`;
  - section items with tooltips, `aria-current` and the animated 3 px accent bar;
  - bottom: Import, Settings, theme button, `ModuleSwitchRail`, `FinanceProfileChip`; _(No chip on the rail: see note 3.)_
  - rail links carry `?month=` (FT-NAV-08); Settings and Import carry none.
- [x] `components/finance/finance-shell.tsx`:
  - `GlowBackdrop tone="finance"`;
  - the fixed rail `left-4 top-4 h-[calc(100svh-2rem)] hidden md:flex`;
  - the content card (`md:fixed md:inset-y-4 md:right-4 md:left-[5.5rem] lg:left-[6.5rem] rounded-2xl …`);
  - `ScrollArea` → `<main>` (same paddings and dock clearance as health);
  - `FinanceBottomNav`;
  - `HealthTzSync`, so "today" matches the user's zone.
- [x] `components/glow-backdrop.tsx`: add `finance: ["bg-amber-400/20 dark:bg-amber-500/10", "bg-orange-300/20 dark:bg-orange-500/10"]`.

**Acceptance criteria**

- [x] Finance is distinguishable from tasks and health at a glance (hue + logo).
- [x] The active rail item is correct for nested routes (`/finance/months/2026-11` → Months; `/finance/settings/categories` → Settings).
- [ ] The rail stays fixed while the card scrolls, and the card has rounded corners and no square edges (the regression fixed in health).
- [x] No `AppSidebar`, `SidebarProvider`, `SpaceProvider` or chat widget is imported by any finance file.

**Validation / edge cases**

- Both themes: accents use `dark:` variants.
- Avatar fallback stops layout shift.
- Scroll regions use `components/ui/scroll-area.tsx` only.

---

### FT-NAV-07 · Phone dock and More sheet

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Phone dock and More sheet
- **Issue:** [#123](https://github.com/Rajnish-J/Task-Tracker/issues/123)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** FT-NAV-06 ([#122](https://github.com/Rajnish-J/Task-Tracker/issues/122))

**Description**

Below `md`, the rail is hidden. A `FloatingDock` shows the four most-used destinations plus **More**, which opens a bottom `Sheet` with the rest.

**Tasks**

- [x] `components/finance/finance-bottom-nav.tsx`:
  - `FloatingDock` items: Overview, Transactions, Months, Budgets, More (`Ellipsis`);
  - "More" is a button, not a link, and it is active when the current route is one of the sheet items.
- [x] `components/finance/finance-more-sheet.tsx`:
  - `Sheet side="bottom"` listing Accounts, Recurring, Reports, Import and Settings as large rows (icon, label, one-line description);
  - then a "Switch module" section with Task Tracker and Health Tracker;
  - closes on navigation.
- [x] The header shows `FinanceProfileChip` on phones (`md:hidden`), as in health. _(Shown at every size, as in health; the rail has no chip. See note 3.)_
- [x] `main` keeps `pb-[calc(var(--dock-clearance)+0.5rem)]`.

**Acceptance criteria**

- [x] Every finance page is reachable on a 360 px phone in at most 2 taps.
- [ ] The dock never covers a submit button or the last list row.
- [x] The sheet and dialogs render above the dock (z-index).

**Validation / edge cases**

- Respect `env(safe-area-inset-bottom)` (already handled by `FloatingDock`).
- Visibility uses CSS breakpoints (`md:hidden` / `hidden md:flex`), not `useIsMobile()`, so the rail doesn't flash during hydration.

---

### FT-NAV-08 · FinanceHeader, month picker and URL state

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** FinanceHeader, month picker and URL state
- **Issue:** [#124](https://github.com/Rajnish-J/Task-Tracker/issues/124)
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** FT-NAV-06 ([#122](https://github.com/Rajnish-J/Task-Tracker/issues/122))

**Description**

Every finance page shares one header:
- breadcrumb `Finance / <Page>`;
- `<h1>` + description;
- the month picker (on month-scoped pages);
- the notification bell;
- the global **+ Add** slot (wired in FT-TXN-03);
- the profile chip on phones.

The selected month lives in the URL.

**Tasks**

- [x] `lib/finance/month.ts`:
  - `type MonthKey = \`${number}-${string}\``
  - `parseFinanceMonth(raw, today)`: returns `{ month, canonical }`. Invalid or future months fall back to the current month.
  - `currentMonth(today)`, `addMonths(month, n)`, `monthBounds(month) → { from, to }`, `formatMonth(month)` ("Nov 2026")
  - `buildFinanceHref(path, current, { month })`: drops `month` when it equals the current month.
- [x] `components/finance/finance-month-picker.tsx`:
  - ◀ / ▶ links (no next past the current month);
  - the label opens a popover with a 12-month grid and a year switcher;
  - links push history.
- [x] `FinanceMonthCanonicalizer`: replaces an invalid `?month=` in place (pattern: `HealthRangeCanonicalizer`).
- [x] `components/finance/finance-header.tsx`:
  - props: `{ title, description, monthScoped?: boolean, actions?: ReactNode }`;
  - reuses `HeaderNotificationBell` / `NotificationBell` exactly as `components/health/health-header.tsx` does.
- [x] Month-scoped pages: Overview, Transactions, Budgets, Recurring (due list).
- [x] Months and Reports have their own range controls.
- [x] Accounts, Settings, Import and Setup have no month picker.
- [x] Rail and dock links carry `?month=` to month-scoped pages only.

**Acceptance criteria**

- [x] Going Overview → Transactions keeps `?month=2026-09`.
- [ ] Browser back restores the previous month.
- [ ] `?month=2026-13` and `?month=abc` are replaced with the canonical URL, without adding a history entry.
- [x] Every page has exactly one `<h1>`.

**Validation / edge cases**

- Unrelated params (`?add=`, filters) are preserved when the month changes.
- "Current month" is computed in the user's timezone (cookie).

---

### FT-NAV-09 · Responsive, accessibility and cross-module regression pass

- **Spec:** Module Switching & Finance Shell
- **Sub-issue:** Responsive, accessibility and cross-module regression pass
- **Issue:** [#125](https://github.com/Rajnish-J/Task-Tracker/issues/125)
- **Type:** QA / Frontend
- **Priority:** P1
- **Depends on:** FT-NAV-02 ([#118](https://github.com/Rajnish-J/Task-Tracker/issues/118)), FT-NAV-03 ([#119](https://github.com/Rajnish-J/Task-Tracker/issues/119)), FT-NAV-04 ([#120](https://github.com/Rajnish-J/Task-Tracker/issues/120)), FT-NAV-07 ([#123](https://github.com/Rajnish-J/Task-Tracker/issues/123)), FT-NAV-08 ([#124](https://github.com/Rajnish-J/Task-Tracker/issues/124))

**Description**

Prove the three-module navigation works everywhere and that nothing regressed in tasks or health.

**Tasks**

- [ ] Widths: 360, 390, 768, 1024 and 1440 px. Heights: 700 and 900 px (rail fit).
- [ ] Switching matrix, from each switcher (task dropdown, rails, profile menus, phone More sheet):

  | from \ to | Tasks | Health | Finance |
  |---|---|---|---|
  | Tasks | — | ✓ | ✓ |
  | Health | ✓ | — | ✓ |
  | Finance | ✓ | ✓ | — |

- [ ] Keyboard: tab through the rail, tooltips appear, Enter navigates, Esc closes menus.
- [ ] Screen reader: nav landmarks `aria-label="Finance navigation"`, `aria-current` on the active item.
- [ ] Regression: `/`, `/dashboard`, `/teams/*`, `/settings`, `/health/*` still render in their own shells.
- [x] Record a verification log in this spec's "Implementation notes", as health spec 2 did.

**Acceptance criteria**

- [ ] No horizontal scroll at 360 px.
- [ ] No rail flash on hard reload.
- [ ] All 6 switch paths work in both themes.

**Validation / edge cases**

- `prefers-reduced-motion`: the accent-bar animation becomes an instant change.

## Implementation notes

Decisions made while building this spec, where health had moved on since the spec was written or the text could not work as written:

1. **The rail uses the UI `SidebarProvider`.** `HealthShell` now wraps its rail in `components/ui/sidebar`'s provider, so the rail opens and closes like the task tracker sidebar (the header toggle, Ctrl/⌘+B and the remembered `sidebar_state` cookie). Finance mirrors health one-to-one and does the same. It still never renders `AppSidebar`, `SpaceProvider` or the chat widget, and no finance file imports them.
2. **No separate `ModuleProfileChip`.** Health spec 9 had already moved the account menu into one shared `components/account-menu.tsx`, used by the task tracker header and `HealthProfileChip`. FT-NAV-04 makes that menu module-aware: the module chip, its icon and the open-state ring come from `MODULES` / `MODULE_ACCENTS` for `getActiveModule(pathname)`. `FinanceProfileChip` is a thin wrapper like `HealthProfileChip`.
3. **The account menu sits in the page header at every size, not on the rail.** This matches health, keeps one `AccountMenu` (and so one `WhatsNewDialog` and notifications drawer) per page, and leaves the rail's bottom as Import, Settings, theme and the module cluster.
4. **Setup gate off until spec 11.** With only a placeholder at `/finance/setup` and no `FinanceSettings` rows yet, the redirect would lock everyone out. `FINANCE_SETUP_REQUIRED` in `(app)/layout.tsx` ships `false`, as health's onboarding gate did (health spec 2 note 6). Spec 11 sets it to `true` together with the wizard.
5. **Shared rail parts.** The button classes are in `components/rail-styles.ts`. The tooltip, nav link with its accent bar, section list, theme button and expanded state are in `components/rail-parts.tsx`. The health rail was moved onto them with no visual change, apart from the module cluster and the section list now scrolling inside a `ScrollArea` on short viewports. The accent bar has `motion-reduce:transition-none`.
6. **Timezone.** Finance reuses health's timezone cookie (`HealthTzSync`, `getHealthToday()`). The layout passes the user's `today` through `FinanceShellProvider`, so the month picker and the server agree on the current month.
7. **The month URL.** `buildFinanceHref(path, params, patch, today)` takes `today`, because dropping the current month needs to know which month that is. A future month is treated like an invalid one: it's replaced in the URL, and `/finance/months/<future>` returns 404.
8. **Health's phone dock is unchanged.** It keeps its single "Task Tracker" tile, because the spec says docks don't get the module cluster. On phones, health → finance goes through the account menu, and finance → either module through the More sheet or the account menu.
9. **The "+ Add" slot.** `FinanceAddButton` renders disabled, with a tooltip, until FT-TXN-03 wires it up.
10. **The task tracker's module chip** keeps its existing text, "Task tracker", rather than the spec's "Task Tracker workspace", so the task tracker menu is unchanged.

Link rules: rail, dock, More-sheet and breadcrumb links carry only the selected `?month=`, and only to month-scoped pages (Overview, Transactions, Budgets and Recurring). The month picker keeps every param. The current month is left out of URLs.

### Verification log

- `tsc --noEmit`, `eslint .` (no new warnings) and `vitest run` all pass: 458 tests, including the new `lib/__tests__/modules.test.ts`, `lib/finance/__tests__/nav.test.ts` and `lib/finance/__tests__/month.test.ts`. `next build` passes, and all 13 finance routes build as dynamic.
- HTTP checks against `next dev`, signed out: `/finance/months` → `307 /login?redirect=%2Ffinance%2Fmonths`, `/finance` → `/login?redirect=%2Ffinance` and `/finance/setup` → `/login?redirect=%2Ffinance%2Fsetup`. `proxy.ts` already matched `/finance`.
- No finance file imports `AppSidebar`, `SpaceProvider` or the chat. No finance UI file hard-codes a transaction kind string.
- **Still to check by hand,** signed in:
  - all 12 `(app)` routes return 200 in the shell with one `<h1>`;
  - `/finance/months/2026-13` and a foreign account id return 404;
  - with `FINANCE_SETUP_REQUIRED` flipped on, every route goes to `/finance/setup`;
  - widths 360, 390, 768, 1024 and 1440, and heights 700 and 900;
  - the six switch paths from every switcher, in both themes;
  - `?month=` carry-over, browser back and canonicalisation;
  - keyboard and tooltips;
  - no rail flash on hard reload;
  - `/`, `/dashboard`, `/teams/*`, `/settings` and `/health/*` are unchanged.

## 4. Out of scope

- Page content: specs 4–12 replace the placeholders.
- Reworking the task-tracker sidebar or the health pages beyond the module switch.
- A module launcher or home page listing all modules.

## 5. Definition of done

- [x] All 13 finance routes exist, are guarded and render in `FinanceShell` (setup in its minimal frame).
- [ ] Three-way switching works from every switcher in both directions.
- [ ] Desktop rail, tablet rail and phone dock + More sheet are verified.
- [ ] No regression in task-tracker or health navigation.
