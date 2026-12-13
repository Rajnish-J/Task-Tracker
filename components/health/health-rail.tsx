"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { HeartPulse, LayoutDashboard, MoonStar, SunMedium } from "lucide-react";

import { HealthProfileChip } from "@/components/health/health-profile-chip";
import { useTheme } from "@/components/theme-provider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  HEALTH_ACCENT_CLASSES,
  HEALTH_NAV_ITEMS,
  isHealthNavItemActive,
  type HealthNavItem,
} from "@/lib/health/metrics";
import { buildHealthHref, parseHealthRange } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Shared look for every round rail control: 40px on tablet, 44px on desktop.
const RAIL_BUTTON_BASE =
  "relative flex size-10 shrink-0 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 lg:size-11";
const RAIL_BUTTON_IDLE = "text-muted-foreground hover:bg-foreground/5 hover:text-foreground";
const RAIL_BUTTON = cn(RAIL_BUTTON_BASE, RAIL_BUTTON_IDLE);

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

function RailTooltip({ label, children }: { label: string; children: React.ReactElement }) {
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

  return (
    <RailTooltip label={item.label}>
      <Link
        href={href}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(RAIL_BUTTON_BASE, active ? accent.soft : RAIL_BUTTON_IDLE)}
      >
        {/* Accent bar flush with the rail's inner left edge. */}
        <span
          aria-hidden
          className={cn(
            "absolute -left-[7px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-all duration-200 ease-out lg:-left-[13px]",
            accent.solid,
            active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0",
          )}
        />
        <Icon className="size-5" />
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

  const isDark = mounted && resolvedTheme === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <RailTooltip label={label}>
      <button
        type="button"
        aria-label={label}
        onClick={() => setTheme(isDark ? "light" : "dark")}
        className={RAIL_BUTTON}
      >
        {isDark ? <MoonStar className="size-5" /> : <SunMedium className="size-5" />}
      </button>
    </RailTooltip>
  );
}

// Settings sits at the bottom of the rail with the theme toggle, apart from
// the tracking sections. The phone bottom bar keeps HEALTH_NAV_ITEMS' order.
const sectionItems = HEALTH_NAV_ITEMS.filter((item) => item.key !== "settings");
const settingsItem = HEALTH_NAV_ITEMS.find((item) => item.key === "settings");

// Floating icon rail for tablet and desktop (hidden below md; the bottom bar
// takes over there). Labels live in tooltips only.
export function HealthRail({ className }: { className?: string }) {
  const pathname = usePathname();
  const hrefFor = useHealthNavHref();
  const homeHref = useHealthHomeHref();

  return (
    <nav
      aria-label="Health navigation"
      className={cn(
        "w-14 flex-col items-center gap-2 rounded-2xl border border-border/70 bg-card/70 py-3 shadow-lg shadow-black/5 backdrop-blur-xl lg:w-[72px] lg:py-4 dark:shadow-black/30",
        className,
      )}
    >
      <RailTooltip label="Health Tracker">
        <Link
          href={homeHref}
          aria-label="Health Tracker home"
          className="mb-2 flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:size-11"
        >
          <HeartPulse className="size-5" />
        </Link>
      </RailTooltip>

      <ul className="flex flex-col items-center gap-1.5 lg:gap-2">
        {sectionItems.map((item) => (
          <li key={item.key}>
            <RailNavItem item={item} active={isHealthNavItemActive(item, pathname)} href={hrefFor(item)} />
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col items-center gap-1.5 lg:gap-2">
        {settingsItem ? (
          <RailNavItem
            item={settingsItem}
            active={isHealthNavItemActive(settingsItem, pathname)}
            href={hrefFor(settingsItem)}
          />
        ) : null}
        <RailThemeButton />
        <div aria-hidden className="my-1 h-px w-8 bg-border" />
        <RailTooltip label="Back to Task Tracker">
          <Link href="/" aria-label="Back to Task Tracker" className={RAIL_BUTTON}>
            <LayoutDashboard className="size-5" />
          </Link>
        </RailTooltip>
        <HealthProfileChip side="right" align="end" />
      </div>
    </nav>
  );
}
