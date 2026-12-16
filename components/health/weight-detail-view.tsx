"use client";

import * as React from "react";
import { Scale, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";

import { deleteBodyMetric } from "@/app/health-actions";
import { HealthAddButton } from "@/components/health/health-add-button";
import { RecalculateHint, type RecalculationPreview } from "@/components/health/recalculate-targets-dialog";
import { WeightChart } from "@/components/health/weight-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BMI_CATEGORY_LABELS, type BmiCategory, type HealthTargets } from "@/lib/health/calculations";
import { HEALTH_GOAL_LABELS, type HealthGoal } from "@/lib/health/constants";
import { formatIsoDate, formatTimeOfDay } from "@/lib/health/dates";
import { formatSignedKg, type WeightPoint } from "@/lib/health/progress";
import { isRedirectError } from "@/lib/toast-action";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { cn } from "@/lib/utils";

export type WeightRow = {
  id: string;
  logDate: string;
  weightKg: number;
  bodyFatPct: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  notes: string | null;
  loggedAt: string | null;
};

export type WeightDetailData = {
  today: string;
  timeZone: string | null;
  rangeLabel: string;
  // Weigh-ins in the selected range, oldest first.
  rows: WeightRow[];
  // The last weigh-in before the range (its starting point), if any.
  before: WeightRow | null;
  // The most recent weigh-in overall (same as the dashboard card).
  latest: WeightRow | null;
  // 7-day moving average at each in-range weigh-in.
  average: WeightPoint[];
  goal: HealthGoal;
  targetWeightKg: number | null;
  bmi: { value: number; category: BmiCategory } | null;
  paceSummary: string | null;
  recalc: {
    currentWeightKg: number;
    targetsWeightKg: number;
    current: Partial<Record<keyof HealthTargets, number | null>>;
    preview: RecalculationPreview | null;
  } | null;
};

const dash = "—";
const kg = (value: number | null | undefined) => (value === null || value === undefined ? dash : `${value.toFixed(1)} kg`);

export function WeightDetailView({ data }: { data: WeightDetailData }) {
  const [showAverage, setShowAverage] = React.useState(true);
  const { rows, before, latest, targetWeightKg } = data;

  if (!latest) {
    return (
      <Card className="border-dashed bg-card/60 backdrop-blur">
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400">
            <Scale className="size-6" />
          </span>
          <p className="text-base font-medium">Log your first weigh-in</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Weigh yourself at the same time each day for the clearest trend.
          </p>
          <HealthAddButton metric="weight" />
        </CardContent>
      </Card>
    );
  }

  // Change across the range: from the weigh-in before it (or its first) to the latest.
  const startRow = before ?? rows[0] ?? null;
  const change = startRow && startRow.id !== latest.id ? latest.weightKg - startRow.weightKg : null;
  const remaining = targetWeightKg === null ? null : targetWeightKg - latest.weightKg;
  // Lose: at or below target; gain: at or above; maintain: within 0.05 kg.
  const reachedGoal =
    remaining !== null &&
    (Math.abs(remaining) < 0.05 ||
      (data.goal === "lose" && remaining > 0) ||
      (data.goal === "gain" && remaining < 0));
  const points = rows.map((row) => ({ date: row.logDate, weightKg: row.weightKg }));

  // Newest first for the table; change is against the previous weigh-in.
  const history = rows
    .map((row, index) => {
      const previous = index > 0 ? rows[index - 1] : before;
      return { ...row, change: previous ? row.weightKg - previous.weightKg : null };
    })
    .reverse();

  return (
    <div className="space-y-6">
      {data.recalc ? <RecalculateHint {...data.recalc} /> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <HeroStat
          label="Latest weight"
          value={kg(latest.weightKg)}
          detail={`${formatIsoDate(latest.logDate, { withYear: latest.logDate.slice(0, 4) !== data.today.slice(0, 4) })}${data.bmi ? ` · BMI ${data.bmi.value}` : ""}`}
          detailTitle={data.bmi ? `${BMI_CATEGORY_LABELS[data.bmi.category]}. BMI is informational, not a target.` : undefined}
        />
        <HeroStat
          label={`Change · ${data.rangeLabel}`}
          value={change === null ? dash : formatSignedKg(change)}
          detail={startRow && change !== null ? `since ${formatIsoDate(startRow.logDate)}` : "Needs two weigh-ins"}
          icon={change === null || Math.abs(change) < 0.05 ? undefined : change < 0 ? TrendingDown : TrendingUp}
        />
        {targetWeightKg !== null ? (
          <HeroStat
            label="Remaining to goal"
            value={reachedGoal ? "At target" : `${Math.abs(remaining ?? 0).toFixed(1)} kg to go`}
            detail={`${HEALTH_GOAL_LABELS[data.goal]} · target ${kg(targetWeightKg)}`}
          />
        ) : (
          <HeroStat label="Goal" value={HEALTH_GOAL_LABELS[data.goal]} detail="No target weight set" />
        )}
      </div>

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Trend</CardTitle>
            <CardDescription>{data.paceSummary ?? "Log a few more weigh-ins to see your weekly pace."}</CardDescription>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={showAverage} onCheckedChange={setShowAverage} disabled={points.length < 2} />
            7-day average
          </label>
        </CardHeader>
        <CardContent>
          {points.length > 0 ? (
            <WeightChart
              points={points}
              average={data.average}
              targetWeightKg={targetWeightKg}
              showAverage={showAverage}
            />
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No weigh-ins in this range. Your latest was {kg(latest.weightKg)} on {formatIsoDate(latest.logDate)}.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader>
          <CardTitle>History</CardTitle>
          <CardDescription>
            {rows.length === 0 ? "Nothing logged in this range." : `${rows.length} weigh-in${rows.length === 1 ? "" : "s"} in this range.`}
          </CardDescription>
        </CardHeader>
        {history.length > 0 ? (
          <CardContent className="px-0 sm:px-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Weight</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Body fat</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Waist</TableHead>
                  <TableHead className="w-10">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell title={row.notes ?? undefined}>
                      {formatIsoDate(row.logDate, { withYear: true })}
                      {row.loggedAt ? (
                        <span className="block text-xs text-muted-foreground">
                          {formatTimeOfDay(row.loggedAt, data.timeZone)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{kg(row.weightKg)}</TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        row.change === null ? "text-muted-foreground" : "text-foreground/80",
                      )}
                    >
                      {row.change === null ? dash : formatSignedKg(row.change)}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">
                      {row.bodyFatPct === null ? dash : `${row.bodyFatPct}%`}
                    </TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">
                      {row.waistCm === null ? dash : `${row.waistCm} cm`}
                    </TableCell>
                    <TableCell>
                      <DeleteWeighInButton id={row.id} label={formatIsoDate(row.logDate, { withYear: true })} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}

function HeroStat({
  label,
  value,
  detail,
  detailTitle,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail?: string;
  detailTitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardContent className="space-y-1 p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="flex items-center gap-1.5 text-2xl font-semibold tracking-tight tabular-nums">
          {Icon ? <Icon className="size-5 text-muted-foreground" /> : null}
          {value}
        </p>
        {detail ? (
          <p className="text-xs text-muted-foreground" title={detailTitle}>
            {detail}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function DeleteWeighInButton({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete weigh-in from ${label}`}>
            <Trash2 />
          </Button>
        }
      />
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete this weigh-in?</DialogTitle>
          <DialogDescription>
            The entry from {label} will be removed. If it was your latest, your current weight falls back to the one
            before it.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                try {
                  const result = await deleteBodyMetric(id);
                  if (result.ok) {
                    toast.success(HEALTH_FEEDBACK.entryDeleted, { description: "Weigh-in" });
                    setOpen(false);
                  } else {
                    toast.error(result.message);
                  }
                } catch (error) {
                  if (isRedirectError(error)) throw error;
                  toast.error(networkFailure("delete the weigh-in"));
                }
              })
            }
          >
            {pending ? "Deleting..." : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
