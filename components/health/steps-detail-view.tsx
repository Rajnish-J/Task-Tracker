import { CalendarCheck, Flame, Footprints, Trophy, TriangleAlert } from "lucide-react";

import { ActivityEntriesTable } from "@/components/health/activity-entries-table";
import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { MergeStepsButton } from "@/components/health/merge-steps-button";
import { NutritionMetricSummary } from "@/components/health/nutrition-metric-summary";
import { NutritionTrendChart } from "@/components/health/nutrition-trend-chart";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActivityEntryRow, StepsSummary } from "@/lib/health/activity";
import type { BurnWeight } from "@/lib/health/calculations";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { formatIsoDate } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import type { DailyTarget } from "@/lib/health/nutrition";
import { cn } from "@/lib/utils";

// Body of /health/steps (spec 7 HT-ACT-03): hero against the step target,
// the insight row, daily bars with the best day highlighted, and the entries.
// Everything comes from one StepsSummary, which the dashboard Steps card also
// uses, so the two always show the same totals.

const steps = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function Stat({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border bg-card/80 p-3 backdrop-blur">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5 text-violet-600 dark:text-violet-400" />
        {label}
      </p>
      <p className="mt-1 truncate text-lg font-semibold tabular-nums">{value}</p>
      {detail ? <p className="truncate text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

export function StepsDetailView({
  summary,
  target,
  today,
  rangeLabel,
  burnWeight,
  mergeable,
}: {
  summary: StepsSummary;
  target: DailyTarget;
  today: string;
  rangeLabel: string;
  burnWeight: BurnWeight;
  // Today's steps-only entries; two or more offer "Merge".
  mergeable: ActivityEntryRow[];
}) {
  const config = HEALTH_METRICS.steps;
  const dayLabel = (date: string) => (date === today ? "Today" : formatIsoDate(date));

  return (
    <div className="space-y-6">
      <NutritionMetricSummary
        label={config.label}
        unit="steps"
        accent={config.accent}
        total={summary.total}
        days={summary.days}
        rangeLabel={rangeLabel}
        singleDay={summary.days === 1}
        target={target}
        overIsBad={false}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Footprints} label="7-day average" value={`${steps.format(summary.average7)}`} detail="steps a day" />
        <Stat
          icon={Trophy}
          label="Best day"
          value={summary.best ? steps.format(summary.best.value) : "—"}
          detail={summary.best ? dayLabel(summary.best.date) : `None · ${rangeLabel}`}
        />
        <Stat
          icon={CalendarCheck}
          label="Days met"
          value={`${summary.daysMet} of ${summary.days}`}
          detail={`${summary.consistencyPct}% consistency`}
        />
        <Stat
          icon={Flame}
          label="Current streak"
          value={`${summary.streak}${summary.streakCapped ? "+" : ""} day${summary.streak === 1 && !summary.streakCapped ? "" : "s"}`}
          detail="at or above target"
        />
      </div>

      {summary.suspicious.length > 0 ? (
        <div
          role="note"
          className="flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <p>
            {summary.suspicious.map((point) => `${dayLabel(point.date)} (${steps.format(point.value)})`).join(", ")}{" "}
            {summary.suspicious.length === 1 ? "is" : "are"} above{" "}
            {steps.format(HEALTH_LIMITS.activity.suspiciousDailySteps)} steps. Double-check for a duplicate entry.
          </p>
        </div>
      ) : null}

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader>
          <CardTitle>Daily steps</CardTitle>
          <CardDescription>
            Steps each day against your {target.source === "default" ? "default " : ""}target.
            {summary.best && summary.days > 1 ? ` Best day highlighted: ${dayLabel(summary.best.date)}.` : null}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <NutritionTrendChart
            series={summary.series}
            average={null}
            target={target.value}
            kind="target"
            overIsBad={false}
            unit="steps"
            label={config.label}
            accent={config.accent}
            highlightDate={summary.days > 1 ? (summary.best?.date ?? null) : null}
          />
        </CardContent>
      </Card>

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader>
          <CardTitle>Entries</CardTitle>
          <CardDescription>
            {summary.entries.length === 0
              ? `Nothing logged · ${rangeLabel}.`
              : `${summary.entries.length} entr${summary.entries.length === 1 ? "y" : "ies"} · ${rangeLabel}. Entries on the same day add up.`}
          </CardDescription>
          {mergeable.length >= 2 ? (
            <CardAction>
              <MergeStepsButton
                logDate={today}
                ids={mergeable.map((entry) => entry.id)}
                steps={mergeable.reduce((sum, entry) => sum + (entry.steps ?? 0), 0)}
              />
            </CardAction>
          ) : null}
        </CardHeader>
        <CardContent>
          {summary.entries.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-600 dark:bg-violet-400/15 dark:text-violet-400">
                <Footprints className="size-5" />
              </span>
              <p className="text-sm font-medium">No steps logged yet</p>
              <ActivityLogDialog
                today={today}
                burnWeight={burnWeight}
                mode="steps"
                trigger={<Button size="sm">Log today&apos;s steps</Button>}
              />
            </div>
          ) : (
            <ActivityEntriesTable entries={summary.entries} variant="steps" today={today} burnWeight={burnWeight} />
          )}
        </CardContent>
      </Card>

      <p className={cn("text-xs text-muted-foreground")}>
        Distance is shown only when you logged one. Targets are a general guide, not medical advice.
      </p>
    </div>
  );
}
