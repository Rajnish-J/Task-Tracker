import { Dumbbell, Flame, Timer, Trophy } from "lucide-react";

import { ActivityEntriesTable } from "@/components/health/activity-entries-table";
import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { ActivityTrendChart } from "@/components/health/activity-trend-chart";
import { ActivityTypeFilter } from "@/components/health/activity-type-filter";
import { ProgressRing } from "@/components/health/progress-ring";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatKcal, formatMinutes, type ActivitySummary } from "@/lib/health/activity";
import type { BurnWeight } from "@/lib/health/calculations";
import { ACTIVITY_TYPE_LABELS } from "@/lib/health/constants";

// Body of /health/activity (spec 7 HT-ACT-04): the type filter, a hero with
// workouts, active minutes, estimated burn and the weekly active-minute goal,
// the daily chart, the breakdown by type, and the entries. Everything comes
// from one ActivitySummary, which the dashboard Workouts card also uses.

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function HeroStat({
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
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5 text-indigo-600 dark:text-indigo-400" />
        {label}
      </p>
      <p className="mt-1 truncate text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {detail ? <p className="truncate text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

export function ActivityDetailView({
  summary,
  today,
  rangeLabel,
  burnWeight,
}: {
  summary: ActivitySummary;
  today: string;
  rangeLabel: string;
  burnWeight: BurnWeight;
}) {
  const weekRatio = summary.weeklyGoal > 0 ? summary.weekMinutes / summary.weeklyGoal : 0;
  const weekPct = Math.round(weekRatio * 100);
  const filterLabel = summary.type ? ACTIVITY_TYPE_LABELS[summary.type] : null;
  const maxBreakdown = Math.max(1, ...summary.breakdown.map((row) => row.minutes));
  const empty = summary.entries.length === 0;

  return (
    <div className="space-y-6">
      <ActivityTypeFilter active={summary.type} />

      <Card className="bg-card/80 backdrop-blur">
        <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={weekRatio}
              size={112}
              stroke={10}
              className="text-emerald-500 dark:text-emerald-400"
              label={`${weekPct}% of the weekly active-minute goal`}
            >
              <span className="text-xl font-semibold tabular-nums">{weekPct}%</span>
              <span className="text-[11px] text-muted-foreground">of week</span>
            </ProgressRing>
            <div className="min-w-0 text-sm">
              <p className="font-medium">Last 7 days</p>
              <p className="tabular-nums text-muted-foreground">
                {whole.format(summary.weekMinutes)} of {summary.weeklyGoal} active minutes
              </p>
              <p className="text-xs text-muted-foreground">
                {summary.weekMinutes >= summary.weeklyGoal
                  ? "Weekly goal reached"
                  : `${whole.format(summary.weeklyGoal - summary.weekMinutes)} min to go`}
              </p>
            </div>
          </div>
          <div className="grid flex-1 grid-cols-3 gap-4 border-t pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
            <HeroStat
              icon={Dumbbell}
              label={filterLabel ? `${filterLabel} workouts` : "Workouts"}
              value={whole.format(summary.workouts)}
              detail={rangeLabel}
            />
            <HeroStat icon={Timer} label="Active minutes" value={formatMinutes(summary.activeMinutes)} detail={rangeLabel} />
            <HeroStat icon={Flame} label="Estimated burn" value={formatKcal(summary.burned)} detail="an estimate" />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="bg-card/80 backdrop-blur lg:col-span-3">
          <CardHeader>
            <CardTitle>Daily activity</CardTitle>
            <CardDescription>
              Estimated burn and active minutes each day{filterLabel ? ` for ${filterLabel.toLowerCase()}` : ""}. Several
              workouts on one day add up.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActivityTrendChart series={summary.series} />
          </CardContent>
        </Card>

        <Card className="bg-card/80 backdrop-blur lg:col-span-2">
          <CardHeader>
            <CardTitle>By type</CardTitle>
            <CardDescription>Active minutes per activity · {rangeLabel}.</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.breakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground">No workouts in this range.</p>
            ) : (
              <ul className="space-y-3">
                {summary.breakdown.map((row) => (
                  <li key={row.type} className={summary.type && summary.type !== row.type ? "opacity-50" : undefined}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{ACTIVITY_TYPE_LABELS[row.type]}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {row.count} × · {formatMinutes(row.minutes)} · {formatKcal(row.burned)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <div
                        className="h-full rounded-full bg-indigo-500 dark:bg-indigo-400"
                        style={{ width: `${Math.max(4, (row.minutes / maxBreakdown) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader>
          <CardTitle>Workouts</CardTitle>
          <CardDescription>
            {empty
              ? `No ${filterLabel ? `${filterLabel.toLowerCase()} ` : ""}workouts · ${rangeLabel}.`
              : `${summary.entries.length} workout${summary.entries.length === 1 ? "" : "s"} · ${rangeLabel}.`}{" "}
            Steps-only walks are on the Steps page.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {empty ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-400">
                <Trophy className="size-5" />
              </span>
              <p className="text-sm font-medium">No workouts logged yet</p>
              <ActivityLogDialog
                today={today}
                burnWeight={burnWeight}
                mode="workout"
                trigger={<Button size="sm">Log a workout</Button>}
              />
            </div>
          ) : (
            <ActivityEntriesTable entries={summary.entries} variant="workouts" today={today} burnWeight={burnWeight} />
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Burn figures are estimates from MET values and your weight, not measurements. They are never taken off your
        calorie target. Distances are in km (no laps).
      </p>
    </div>
  );
}
