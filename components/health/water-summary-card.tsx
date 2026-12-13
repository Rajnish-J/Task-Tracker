import Link from "next/link";
import { ChevronRight, GlassWater } from "lucide-react";

import { ProgressRing } from "@/components/health/progress-ring";
import { WaterQuickAddPopover } from "@/components/health/water-quick-add";
import { HEALTH_RANGE_LABELS, type HealthRange } from "@/lib/health/constants";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import type { DailyTarget } from "@/lib/health/nutrition";
import { buildHealthHref } from "@/lib/health/range";
import { formatMl, waterRatio, type WaterSummary } from "@/lib/health/water";
import { cn } from "@/lib/utils";

// The dashboard's Water card (spec 6 HT-WATER-02). Two separate zones, each
// its own tab stop: the body links to /health/water for the same range, and
// the "+" button beside it opens the quick-add presets. The button is a
// sibling of the link, not a child, so neither ever triggers the other.
//
// "Today" compares today's total with the target; longer ranges compare the
// daily average and show the range total as secondary. The ring stops at
// 100% but the text doesn't (e.g. 112%).
export function WaterSummaryCard({
  summary,
  target,
  range,
}: {
  summary: WaterSummary;
  target: DailyTarget;
  range: HealthRange;
}) {
  const singleDay = summary.days === 1;
  const primary = singleDay ? summary.totalMl : summary.averageMl;
  const ratio = waterRatio(primary, target.value);
  const pct = Math.round(ratio * 100);
  const left = Math.max(0, target.value - primary);
  const href = buildHealthHref(HEALTH_METRICS.water.href, new URLSearchParams({ range }));

  return (
    <div className="relative min-w-0 rounded-xl border bg-card/80 text-card-foreground shadow-xs backdrop-blur">
      <Link
        href={href}
        className="group flex items-center gap-4 rounded-xl p-4 pr-14 outline-none transition-colors hover:bg-muted/30 focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Water: ${formatMl(primary)} ${singleDay ? "today" : "per day on average"}, ${pct}% of target. Open the water page.`}
      >
        <ProgressRing value={ratio} size={88} stroke={8} className="text-sky-500 dark:text-sky-400" label={`${pct}% of daily water target`}>
          <span className="text-base font-semibold tabular-nums">{pct}%</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <GlassWater className="size-4 text-sky-600 dark:text-sky-400" />
            Water
            <span className="text-xs font-normal">· {HEALTH_RANGE_LABELS[range]}</span>
          </p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatMl(primary)}
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">{singleDay ? "today" : "avg / day"}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            of {formatMl(target.value)}
            {target.source === "default" ? " (default goal)" : " target"}
            {" · "}
            <span className={cn(left === 0 && "font-medium text-emerald-600 dark:text-emerald-400")}>
              {left === 0 ? "Goal reached" : `${formatMl(left)} left`}
            </span>
          </p>
          {!singleDay ? (
            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {formatMl(summary.totalMl, { litres: true })} in {summary.days} days
            </p>
          ) : null}
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
      <div className="absolute top-3 right-3">
        <WaterQuickAddPopover />
      </div>
    </div>
  );
}
