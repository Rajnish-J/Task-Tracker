import Link from "next/link";
import { ChevronRight, Footprints, Plus } from "lucide-react";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { ProgressRing } from "@/components/health/progress-ring";
import { Button } from "@/components/ui/button";
import type { StepsSummary } from "@/lib/health/activity";
import type { BurnWeight } from "@/lib/health/calculations";
import { HEALTH_RANGE_LABELS, type HealthRange } from "@/lib/health/constants";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import type { DailyTarget } from "@/lib/health/nutrition";
import { buildHealthHref } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// The dashboard's Steps card (spec 7). Like the Water card it has two zones,
// each its own tab stop: the body links to /health/steps for the same range,
// and the "+" beside it opens the steps dialog. "Today" compares today's
// total with the target; longer ranges compare the daily average.

const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function StepsSummaryCard({
  summary,
  target,
  range,
  today,
  burnWeight,
}: {
  summary: StepsSummary;
  target: DailyTarget;
  range: HealthRange;
  today: string;
  burnWeight: BurnWeight;
}) {
  const singleDay = summary.days === 1;
  const primary = singleDay ? summary.total : summary.average;
  const ratio = target.value > 0 ? primary / target.value : 0;
  const pct = Math.round(ratio * 100);
  const left = Math.max(0, target.value - primary);
  const href = buildHealthHref(HEALTH_METRICS.steps.href, new URLSearchParams({ range }));

  return (
    <div className="relative min-w-0 rounded-xl border bg-card/80 text-card-foreground shadow-xs backdrop-blur">
      <Link
        href={href}
        className="group flex items-center gap-4 rounded-xl p-4 pr-14 outline-none transition-colors hover:bg-muted/30 focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Steps: ${format.format(primary)} ${singleDay ? "today" : "per day on average"}, ${pct}% of target. Open the steps page.`}
      >
        <ProgressRing value={ratio} size={88} stroke={8} className="text-violet-500 dark:text-violet-400" label={`${pct}% of daily step target`}>
          <span className="text-base font-semibold tabular-nums">{pct}%</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <Footprints className="size-4 text-violet-600 dark:text-violet-400" />
            Steps
            <span className="text-xs font-normal">· {HEALTH_RANGE_LABELS[range]}</span>
          </p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            {format.format(primary)}
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">{singleDay ? "today" : "avg / day"}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            of {format.format(target.value)}
            {target.source === "default" ? " (default goal)" : " target"}
            {" · "}
            <span className={cn(left === 0 && "font-medium text-emerald-600 dark:text-emerald-400")}>
              {left === 0 ? "Goal reached" : `${format.format(left)} left`}
            </span>
          </p>
          {!singleDay ? (
            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {format.format(summary.total)} in {summary.days} days
            </p>
          ) : null}
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
      <div className="absolute top-3 right-3">
        <ActivityLogDialog
          today={today}
          burnWeight={burnWeight}
          mode="steps"
          trigger={
            <Button type="button" variant="outline" size="icon-sm" aria-label="Add steps" className="bg-background/80">
              <Plus />
            </Button>
          }
        />
      </div>
    </div>
  );
}
