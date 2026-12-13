import { CalendarDays } from "lucide-react";

import type { ResolvedHealthRange } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// "Last 7 days · Mar 1 – Mar 7" plus what the deltas compare against, so the
// numbers on the page always say which window they cover.
export function HealthRangeSummary({ range, className }: { range: ResolvedHealthRange; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground", className)}>
      <CalendarDays className="size-4 shrink-0" aria-hidden />
      <span className="font-medium text-foreground">{range.label}</span>
      <span aria-hidden>·</span>
      <span className="tabular-nums">{range.dates}</span>
      {range.days > 1 ? (
        <>
          <span aria-hidden>·</span>
          <span className="tabular-nums">{range.days} days</span>
        </>
      ) : null}
      <span className="w-full text-xs sm:w-auto sm:before:mr-2 sm:before:content-['·']">
        Compared with {range.previousLabel}
      </span>
    </p>
  );
}
