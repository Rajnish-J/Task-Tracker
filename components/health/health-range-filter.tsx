"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { useHealthRangeTransition } from "@/components/health/health-range-transition";
import { HEALTH_RANGE_LABELS, HEALTH_RANGE_VALUES, type HealthRange } from "@/lib/health/constants";
import { buildHealthHref, parseHealthRange } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Compact labels so all six segments fit a 360px screen.
const SHORT_LABELS: Record<HealthRange, string> = {
  "1d": "Today",
  "3d": "3D",
  "5d": "5D",
  "7d": "1W",
  "14d": "2W",
  "30d": "1M",
};

// Segmented date-range control. The range lives in `?range=` (each pick pushes
// a history entry, so back/forward restore the previous range) and every other
// param is kept. A plain click navigates inside the shared range transition so
// the page can show its skeleton at once; the segments stay real links, so
// modified clicks (new tab, new window) still work.
export function HealthRangeFilter({ className }: { className?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate } = useHealthRangeTransition();
  const { range: active } = parseHealthRange(searchParams.get("range"));

  return (
    <div
      role="group"
      aria-label="Date range"
      className={cn(
        "no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border/70 bg-card/70 p-1 backdrop-blur",
        className,
      )}
    >
      {HEALTH_RANGE_VALUES.map((range) => {
        const selected = range === active;
        const href = buildHealthHref(pathname, searchParams, { range });
        return (
          <Link
            key={range}
            href={href}
            scroll={false}
            onClick={(event) => {
              if (event.defaultPrevented || event.button !== 0) return;
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (!selected) navigate(href);
            }}
            aria-current={selected ? "true" : undefined}
            aria-label={HEALTH_RANGE_LABELS[range]}
            title={HEALTH_RANGE_LABELS[range]}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
              selected && "bg-emerald-500/15 text-emerald-700 hover:text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 dark:hover:text-emerald-300",
            )}
          >
            <span className="sm:hidden">{SHORT_LABELS[range]}</span>
            <span className="hidden sm:inline">{HEALTH_RANGE_LABELS[range]}</span>
          </Link>
        );
      })}
    </div>
  );
}

// Replaces an unknown `?range=` (e.g. `?range=90d`) with the canonical URL so
// the address bar never disagrees with what the page shows. Other params stay.
export function HealthRangeCanonicalizer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const raw = searchParams.getAll("range");
  const invalid = raw.length > 1 || (raw.length === 1 && !parseHealthRange(raw[0]).valid);

  React.useEffect(() => {
    if (invalid) {
      router.replace(buildHealthHref(pathname, searchParams), { scroll: false });
    }
  }, [invalid, pathname, router, searchParams]);

  return null;
}
