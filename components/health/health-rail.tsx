"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { HeartPulse } from "lucide-react";

import { ModuleSwitchRail } from "@/components/module-switch-rail";
import {
  RailNavLink,
  RailSectionList,
  RailThemeButton,
  RailTooltip,
  useRailExpanded,
} from "@/components/rail-parts";
import { railFrame } from "@/components/rail-styles";
import {
  HEALTH_ACCENT_CLASSES,
  HEALTH_NAV_ITEMS,
  isHealthNavItemActive,
  type HealthNavItem,
} from "@/lib/health/metrics";
import { MODULE_ACCENTS } from "@/lib/modules";
import { buildHealthHref, parseHealthRange } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Destination href for a rail item, carrying the current date range and day
// (`?range=`, `?date=`; no other params) into the pages that have a range filter.
export function useHealthNavHref() {
  const searchParams = useSearchParams();
  const { range } = parseHealthRange(searchParams.get("range"));
  const date = searchParams.get("date");
  return (item: HealthNavItem) =>
    item.key === "settings" || item.key === "chat" ? item.href : buildHealthHref(item.href, null, date ? { range, date } : { range });
}

// The dashboard for the current range, for "home" links (the rail logo, the
// breadcrumb), so going back from a metric page keeps the range.
export function useHealthHomeHref(): string {
  const searchParams = useSearchParams();
  const { range } = parseHealthRange(searchParams.get("range"));
  const date = searchParams.get("date");
  return buildHealthHref("/health", null, date ? { range, date } : { range });
}

function HealthRailItem({ item, pathname, href }: { item: HealthNavItem; pathname: string; href: string }) {
  return (
    <RailNavLink
      href={href}
      label={item.label}
      icon={item.icon}
      active={isHealthNavItemActive(item, pathname)}
      accent={HEALTH_ACCENT_CLASSES[item.accent]}
    />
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
      className={railFrame(expanded, className)}
    >
      <RailTooltip label="Health Tracker">
        <Link
          href={homeHref}
          aria-label="Health Tracker home"
          className={cn(
            "mb-2 flex shrink-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            expanded && "px-1",
          )}
        >
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md lg:size-11",
              MODULE_ACCENTS.health.gradient,
            )}
          >
            <HeartPulse className="size-5" />
          </span>
          {expanded ? <span className="truncate font-semibold">Health Tracker</span> : null}
        </Link>
      </RailTooltip>

      <RailSectionList>
        {sectionItems.map((item) => (
          <li key={item.key}>
            <HealthRailItem item={item} pathname={pathname} href={hrefFor(item)} />
          </li>
        ))}
      </RailSectionList>

      <div className={cn("flex shrink-0 flex-col gap-1.5 lg:gap-2", expanded ? "items-stretch" : "items-center")}>
        {settingsItem ? <HealthRailItem item={settingsItem} pathname={pathname} href={hrefFor(settingsItem)} /> : null}
        <RailThemeButton />
        <ModuleSwitchRail />
      </div>
    </nav>
  );
}
