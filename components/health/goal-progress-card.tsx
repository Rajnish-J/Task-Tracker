import Link from "next/link";
import { ArrowRight, Flag, Scale, Settings2 } from "lucide-react";

import { BodyMetricDialog, type BodyMetricPrefill } from "@/components/health/body-metric-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HEALTH_GOAL_LABELS } from "@/lib/health/constants";
import { formatIsoDate } from "@/lib/health/dates";
import { formatSignedKg, GOAL_STATUS_LABELS, type GoalProgress, type GoalStatus } from "@/lib/health/progress";
import { cn } from "@/lib/utils";

// Neutral colours only: "behind" is never red.
const STATUS_CLASSES: Record<GoalStatus, string> = {
  on_track: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  ahead: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  behind: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  reached: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  off_range: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
};

const kg = (value: number) => `${value.toFixed(1)} kg`;
const perWeek = (value: number) => `${formatSignedKg(value)}/week`;

// "Am I on track?" panel above the dashboard grid (spec 3 HT-METRIC-06).
export function GoalProgressCard({
  progress,
  today,
  latest,
}: {
  progress: GoalProgress;
  today: string;
  latest: BodyMetricPrefill | null;
}) {
  const addWeighIn = (
    <BodyMetricDialog
      today={today}
      latest={latest}
      trigger={
        <Button size="sm" variant="outline">
          <Scale />
          Add weigh-in
        </Button>
      }
    />
  );

  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Flag className="size-4 text-rose-500" />
            Goal progress
          </CardTitle>
          <CardDescription>
            {progress.kind === "weight" ? HEALTH_GOAL_LABELS[progress.goal] : "Track your weight to see your pace."}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          {progress.kind === "weight" ? (
            progress.status ? (
              <Badge className={cn("h-6 px-2.5", STATUS_CLASSES[progress.status])}>{GOAL_STATUS_LABELS[progress.status]}</Badge>
            ) : (
              <Badge variant="outline" className="h-6 px-2.5 text-muted-foreground">
                Not enough data yet
              </Badge>
            )
          ) : null}
          {addWeighIn}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {progress.kind === "empty" ? (
          <p className="text-sm text-muted-foreground">
            Log your first weigh-in to start tracking progress toward your goal.
          </p>
        ) : progress.goal === "maintain" ? (
          <MaintainBody progress={progress} />
        ) : (
          <ChangeBody progress={progress} />
        )}

        {progress.kind === "weight" ? <PaceLine progress={progress} /> : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <p className="text-xs text-muted-foreground">
            Motivational estimates from your logs, not medical advice.
          </p>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/health/weight" />}>
              Weight
              <ArrowRight />
            </Button>
            <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/health/settings#targets" />}>
              <Settings2 />
              Targets
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

type WeightProgress = Extract<GoalProgress, { kind: "weight" }>;

function ChangeBody({ progress }: { progress: WeightProgress }) {
  const { currentWeightKg, targetWeightKg, startWeightKg, remainingKg, progressPct } = progress;
  if (targetWeightKg === null) {
    return (
      <div className="space-y-1">
        <p className="text-2xl font-semibold tabular-nums">{kg(currentWeightKg)}</p>
        <p className="text-sm text-muted-foreground">
          Set a target weight in{" "}
          <Link href="/health/settings" className="underline underline-offset-4">
            settings
          </Link>{" "}
          to see progress toward it.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums">
          {kg(currentWeightKg)}
          <span className="mx-2 text-base font-normal text-muted-foreground">→</span>
          <span className="text-base font-medium text-muted-foreground">{kg(targetWeightKg)}</span>
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {progress.status === "reached" ? "Target reached" : `${Math.abs(remainingKg ?? 0).toFixed(1)} kg to go`}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Progress from start weight to target weight"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct ?? 0}
        className="h-2.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-rose-500 to-emerald-500 transition-[width]"
          style={{ width: `${progressPct ?? 0}%` }}
        />
      </div>
      <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
        <span>Start {kg(startWeightKg)}</span>
        <span>{progressPct ?? 0}%</span>
      </p>
    </div>
  );
}

function MaintainBody({ progress }: { progress: WeightProgress }) {
  const band = progress.band!;
  // Scale: the band plus 1.5 kg either side, widened to include the current weight.
  const min = Math.min(band.min - 1.5, progress.currentWeightKg - 0.5);
  const max = Math.max(band.max + 1.5, progress.currentWeightKg + 0.5);
  const pos = (value: number) => `${((value - min) / (max - min)) * 100}%`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-2xl font-semibold tabular-nums">{kg(progress.currentWeightKg)}</p>
        <p className="text-sm text-muted-foreground tabular-nums">
          Range {band.min.toFixed(1)}–{band.max.toFixed(1)} kg
        </p>
      </div>
      <div className="relative h-2.5 rounded-full bg-muted" aria-hidden>
        <div
          className="absolute inset-y-0 rounded-full bg-emerald-500/40"
          style={{ left: pos(band.min), width: `calc(${pos(band.max)} - ${pos(band.min)})` }}
        />
        <div
          className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground"
          style={{ left: pos(progress.currentWeightKg) }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Latest weigh-in {formatIsoDate(progress.latestDate)}. Staying within ±1 kg of your reference weight counts as on
        track.
      </p>
    </div>
  );
}

function PaceLine({ progress }: { progress: WeightProgress }) {
  if (!progress.pace) {
    return (
      <p className="text-sm text-muted-foreground">
        Not enough data yet. Pace needs at least two weigh-ins three or more days apart.
      </p>
    );
  }
  const { pace } = progress;
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-xs text-muted-foreground">Current pace</dt>
        <dd className="font-medium tabular-nums">{perWeek(pace.kgPerWeek)}</dd>
        <dd className="text-xs text-muted-foreground">
          {pace.smoothed ? "7-day averages" : "first vs latest"} over {pace.spanDays} days
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Planned</dt>
        <dd className="font-medium tabular-nums">
          {progress.goal === "maintain" ? "Hold steady" : perWeek(progress.plannedKgPerWeek)}
        </dd>
      </div>
      {progress.goal !== "maintain" ? (
        <div>
          <dt className="text-xs text-muted-foreground">Estimate</dt>
          <dd className="font-medium tabular-nums">
            {progress.status === "reached"
              ? "Reached"
              : progress.daysRemaining !== null && progress.etaDate
                ? `~${formatDuration(progress.daysRemaining)}`
                : "—"}
          </dd>
          <dd className="text-xs text-muted-foreground">
            {progress.status === "reached"
              ? "Consider a maintain goal"
              : progress.etaDate
                ? `around ${formatIsoDate(progress.etaDate, { withYear: true })} at this pace`
                : "Shown once you're moving toward your target"}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

function formatDuration(days: number): string {
  if (days < 14) return `${days} day${days === 1 ? "" : "s"}`;
  if (days < 120) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(days / 30.4)} months`;
}
