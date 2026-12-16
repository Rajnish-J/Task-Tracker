"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import {
  HEALTH_ACCENT_CLASSES,
  HEALTH_METRICS,
  HEALTH_TAB_GROUPS,
  healthMetricHref,
  matchesHealthRoute,
  type HealthTabGroup,
} from "@/lib/health/metrics";
import { parseHealthRange } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Horizontal metric switcher for the nutrition and activity pages. Plain links
// (so each metric has its own URL) that carry the range and the day (`?date=`), and nothing else: a
// page's own params (`?add=`, `?entry=`, `?type=`) stay on that page. Scrolls sideways on narrow screens, with the active
// tab brought into view.
export function HealthMetricTabs({ group }: { group: HealthTabGroup }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { range } = parseHealthRange(searchParams.get("range"));
  const date = searchParams.get("date");
  const config = HEALTH_TAB_GROUPS[group];
  const accent = HEALTH_ACCENT_CLASSES[config.accent];
  const listRef = React.useRef<HTMLUListElement>(null);
  const activeRef = React.useRef<HTMLAnchorElement>(null);

  React.useEffect(() => {
    const list = listRef.current;
    const tab = activeRef.current;
    if (!list || !tab) return;
    // Set scrollLeft directly: scrollIntoView could also scroll the page.
    list.scrollLeft = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);

  return (
    <nav aria-label={config.label} className="-mx-4 border-b border-border/70 md:mx-0">
      <ul ref={listRef} className="no-scrollbar relative flex gap-1 overflow-x-auto px-4 md:px-0">
        {config.keys.map((key) => {
          const metric = HEALTH_METRICS[key];
          const active = matchesHealthRoute(pathname, metric.href);
          const label = "shortLabel" in metric ? metric.shortLabel : metric.label;
          return (
            <li key={key} className="shrink-0">
              <Link
                ref={active ? activeRef : undefined}
                href={healthMetricHref(key, range, date)}
                scroll={false}
                aria-current={active ? "page" : undefined}
                aria-label={metric.label}
                className={cn(
                  "relative flex h-10 items-center px-3 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:rounded-md focus-visible:ring-3 focus-visible:ring-ring/50",
                  active && "text-foreground",
                )}
              >
                {label}
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-2 -bottom-px h-0.5 rounded-full transition-opacity",
                    accent.solid,
                    active ? "opacity-100" : "opacity-0",
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
