import Link from "next/link";
import { ChevronRight, Dumbbell, Plus } from "lucide-react";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { ProgressRing } from "@/components/health/progress-ring";
import { Button } from "@/components/ui/button";
import { formatKcal, formatMinutes, type ActivitySummary } from "@/lib/health/activity";
import type { BurnWeight } from "@/lib/health/calculations";
import { HEALTH_RANGE_LABELS, type HealthRange } from "@/lib/health/constants";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { buildHealthHref } from "@/lib/health/range";

// The dashboard's Workouts card (spec 7). The body links to /health/activity
// for the same range and the "+" beside it opens the workout dialog, as two
// separate tab stops. It shows the range's workouts, active minutes and
// estimated burn; the ring is the last 7 days against the weekly goal.

export function WorkoutsSummaryCard({
  summary,
  range,
  today,
  burnWeight,
}: {
  summary: ActivitySummary;
  range: HealthRange;
  today: string;
  burnWeight: BurnWeight;
}) {
  const ratio = summary.weeklyGoal > 0 ? summary.weekMinutes / summary.weeklyGoal : 0;
  const pct = Math.round(ratio * 100);
  const href = buildHealthHref(HEALTH_METRICS.activity.href, new URLSearchParams({ range }));

  return (
    <div className="relative min-w-0 rounded-xl border bg-card/80 text-card-foreground shadow-xs backdrop-blur">
      <Link
        href={href}
        className="group flex items-center gap-4 rounded-xl p-4 pr-14 outline-none transition-colors hover:bg-muted/30 focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={`Workouts: ${summary.workouts} ${summary.days === 1 ? "today" : `in the last ${summary.days} days`}, ${formatMinutes(summary.activeMinutes)} active, ${pct}% of the weekly goal. Open the workouts page.`}
      >
        <ProgressRing value={ratio} size={88} stroke={8} className="text-indigo-500 dark:text-indigo-400" label={`${pct}% of the weekly active-minute goal`}>
          <span className="text-base font-semibold tabular-nums">{pct}%</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <Dumbbell className="size-4 text-indigo-600 dark:text-indigo-400" />
            Workouts
            <span className="text-xs font-normal">· {HEALTH_RANGE_LABELS[range]}</span>
          </p>
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            {summary.workouts}
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              {summary.workouts === 1 ? "workout" : "workouts"} · {formatMinutes(summary.activeMinutes)}
            </span>
          </p>
          <p className="truncate text-xs text-muted-foreground tabular-nums">
            {summary.burned > 0 ? `${formatKcal(summary.burned)} burned (est.)` : "No burn logged"}
          </p>
          <p className="truncate text-xs text-muted-foreground tabular-nums">
            {summary.weekMinutes} of {summary.weeklyGoal} min this week
          </p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
      <div className="absolute top-3 right-3">
        <ActivityLogDialog
          today={today}
          burnWeight={burnWeight}
          mode="workout"
          trigger={
            <Button type="button" variant="outline" size="icon-sm" aria-label="Add workout" className="bg-background/80">
              <Plus />
            </Button>
          }
        />
      </div>
    </div>
  );
}
