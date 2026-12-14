"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { HeartPulse, LayoutDashboard, MoonStar, SunMedium } from "lucide-react";

import { useTheme } from "@/components/theme-provider";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  HEALTH_ACCENT_CLASSES,
  HEALTH_NAV_ITEMS,
  isHealthNavItemActive,
  type HealthNavItem,
} from "@/lib/health/metrics";
import { buildHealthHref, parseHealthRange } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Shared look for every rail control. Collapsed: a 40px circle on tablet,
// 44px on desktop, labelled by its tooltip. Expanded: a full-width row with
// the icon and its label.
const RAIL_BUTTON_SHARED =
  "relative flex shrink-0 items-center outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50";
const RAIL_BUTTON_COLLAPSED = "size-10 justify-center rounded-full lg:size-11";
const RAIL_BUTTON_EXPANDED = "h-10 w-full justify-start gap-3 rounded-xl px-3 text-sm font-medium lg:h-11";
const RAIL_BUTTON_IDLE = "text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

function railButton(expanded: boolean, ...classes: (string | false | undefined)[]) {
  return cn(RAIL_BUTTON_SHARED, expanded ? RAIL_BUTTON_EXPANDED : RAIL_BUTTON_COLLAPSED, ...classes);
}

// Whether the rail shows labels: the task tracker's sidebar state (the same
// cookie, Ctrl/⌘+B shortcut and header toggle), on tablet and desktop.
function useRailExpanded(): boolean {
  return useSidebar().state === "expanded";
}

// Destination href for a rail item, carrying the current date range (but no
// other params) into the pages that have a range filter.
export function useHealthNavHref() {
  const searchParams = useSearchParams();
  const { range } = parseHealthRange(searchParams.get("range"));
  return (item: HealthNavItem) =>
    item.key === "settings" ? item.href : buildHealthHref(item.href, null, { range });
}

// The dashboard for the current range, for "home" links (the rail logo, the
// breadcrumb), so going back from a metric page keeps the range.
export function useHealthHomeHref(): string {
  const searchParams = useSearchParams();
  const { range } = parseHealthRange(searchParams.get("range"));
  return buildHealthHref("/health", null, { range });
}

// Collapsed controls show their label in a tooltip; expanded ones show it
// inline, so the tooltip would only repeat it.
function RailTooltip({ label, children }: { label: string; children: React.ReactElement }) {
  const expanded = useRailExpanded();
  if (expanded) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right" sideOffset={14}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function RailNavItem({ item, active, href }: { item: HealthNavItem; active: boolean; href: string }) {
  const accent = HEALTH_ACCENT_CLASSES[item.accent];
  const Icon = item.icon;
  const expanded = useRailExpanded();

  return (
    <RailTooltip label={item.label}>
      <Link
        href={href}
        aria-label={expanded ? undefined : item.label}
        aria-current={active ? "page" : undefined}
        className={railButton(expanded, active ? accent.soft : RAIL_BUTTON_IDLE)}
      >
        {/* Accent bar flush with the rail's inner left edge. */}
        <span
          aria-hidden
          className={cn(
            "absolute -left-[7px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-all duration-200 ease-out",
            !expanded && "lg:-left-[13px]",
            accent.solid,
            active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0",
          )}
        />
        <Icon className="size-5 shrink-0" />
        {expanded ? <span className="truncate">{item.label}</span> : null}
      </Link>
    </RailTooltip>
  );
}

function RailThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    // Mount flag to avoid a hydration mismatch between the SSR default and
    // the client-resolved theme (same pattern as mode-toggle.tsx).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const expanded = useRailExpanded();
  const isDark = mounted && resolvedTheme === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <RailTooltip label={label}>
      <button
        type="button"
        aria-label={label}
        onClick={() => setTheme(isDark ? "light" : "dark")}
        className={railButton(expanded, RAIL_BUTTON_IDLE)}
      >
        {isDark ? <MoonStar className="size-5 shrink-0" /> : <SunMedium className="size-5 shrink-0" />}
        {expanded ? <span className="truncate">{isDark ? "Dark theme" : "Light theme"}</span> : null}
      </button>
    </RailTooltip>
  );
}

// Settings sits at the bottom of the rail with the theme toggle, apart from
// the tracking sections. The phone bottom bar keeps HEALTH_NAV_ITEMS' order.
const sectionItems = HEALTH_NAV_ITEMS.filter((item) => item.key !== "settings");
const settingsItem = HEALTH_NAV_ITEMS.find((item) => item.key === "settings");

// Floating rail for tablet and desktop (hidden below md; the bottom bar takes
// over there). It opens and closes like the task tracker's sidebar: expanded
// it shows each section's label, collapsed only its icon with a tooltip.
// `data-state` lets the content card beside it (a CSS peer) move with it.
export function HealthRail({ className }: { className?: string }) {
  const pathname = usePathname();
  const hrefFor = useHealthNavHref();
  const homeHref = useHealthHomeHref();
  const expanded = useRailExpanded();

  return (
    <nav
      aria-label="Health navigation"
      data-state={expanded ? "expanded" : "collapsed"}
      className={cn(
        "flex-col gap-2 overflow-hidden rounded-2xl border border-border/70 bg-card/70 py-3 shadow-lg shadow-black/5 backdrop-blur-xl transition-[width] duration-200 ease-linear lg:py-4 dark:shadow-black/30",
        expanded ? "w-60 items-stretch px-2" : "w-14 items-center lg:w-[72px]",
        className,
      )}
    >
      <RailTooltip label="Health Tracker">
        <Link
          href={homeHref}
          aria-label="Health Tracker home"
          className={cn(
            "mb-2 flex items-center gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            expanded && "px-1",
          )}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25 lg:size-11">
            <HeartPulse className="size-5" />
          </span>
          {expanded ? <span className="truncate font-semibold">Health Tracker</span> : null}
        </Link>
      </RailTooltip>

      <ul className={cn("flex flex-col gap-1.5 lg:gap-2", expanded ? "items-stretch" : "items-center")}>
        {sectionItems.map((item) => (
          <li key={item.key}>
            <RailNavItem item={item} active={isHealthNavItemActive(item, pathname)} href={hrefFor(item)} />
          </li>
        ))}
      </ul>

      <div className={cn("mt-auto flex flex-col gap-1.5 lg:gap-2", expanded ? "items-stretch" : "items-center")}>
        {settingsItem ? (
          <RailNavItem
            item={settingsItem}
            active={isHealthNavItemActive(settingsItem, pathname)}
            href={hrefFor(settingsItem)}
          />
        ) : null}
        <RailThemeButton />
        <div aria-hidden className={cn("my-1 h-px bg-border", expanded ? "mx-3" : "w-8")} />
        <RailTooltip label="Back to Task Tracker">
          <Link
            href="/"
            aria-label={expanded ? undefined : "Back to Task Tracker"}
            className={railButton(expanded, RAIL_BUTTON_IDLE)}
          >
            <LayoutDashboard className="size-5 shrink-0" />
            {expanded ? <span className="truncate">Back to Task Tracker</span> : null}
          </Link>
        </RailTooltip>
      </div>
    </nav>
  );
}
