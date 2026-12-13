import { ProgressRing } from "@/components/health/progress-ring";
import { Card, CardContent } from "@/components/ui/card";
import { HEALTH_ACCENT_CLASSES, type HealthAccent } from "@/lib/health/metrics";
import { targetProgress, type DailyTarget } from "@/lib/health/nutrition";
import { cn } from "@/lib/utils";

// Hero for a nutrition page (spec 5 HT-NUTRI-03/04): a ring for today's (or the
// average day's) progress against the daily target, with the range total,
// daily average, target and what's left. A limit (sugar) turns rose when it's
// exceeded; a target you can pass freely (fiber, protein) never shows a
// negative "remaining".

function format(value: number, unit: string): string {
  const decimals = unit === "kcal" || unit === "ml" ? 0 : 1;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(value)} ${unit}`;
}

export function NutritionMetricSummary({
  label,
  unit,
  accent,
  total,
  days,
  rangeLabel,
  singleDay,
  target,
  overIsBad,
}: {
  label: string;
  unit: string;
  accent: HealthAccent;
  total: number;
  days: number;
  rangeLabel: string;
  // The range is just today: compare today's total, not an average.
  singleDay: boolean;
  target: DailyTarget | null;
  overIsBad: boolean;
}) {
  const average = days > 0 ? total / days : 0;
  const basis = singleDay ? total : average;
  const progress = target ? targetProgress(basis, target.value, overIsBad) : null;
  const isLimit = target?.kind === "limit";
  const exceeded = progress?.exceeded ?? false;
  const reached = progress !== null && !overIsBad && progress.remaining === 0;
  const ringClass = exceeded ? "text-rose-500 dark:text-rose-400" : HEALTH_ACCENT_CLASSES[accent].text;
  const pct = progress ? Math.round(progress.ratio * 100) : null;
  const basisLabel = singleDay ? "today" : "per day on average";

  let status: string;
  if (!target || !progress) status = `No daily ${label.toLowerCase()} target set.`;
  else if (exceeded) status = `${format(progress.over, unit)} over ${isLimit ? "the limit" : "target"} ${basisLabel}`;
  else if (reached) status = `Target reached ${basisLabel}`;
  else status = `${format(progress.remaining, unit)} ${isLimit ? "below the limit" : "to go"} ${basisLabel}`;

  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardContent className="flex flex-col gap-5 p-4 sm:flex-row sm:items-center">
        <ProgressRing
          value={progress?.ratio ?? 0}
          className={ringClass}
          label={pct === null ? `${label}: no target` : `${pct}% of daily ${isLimit ? "limit" : "target"}`}
        >
          <span className="text-xl font-semibold tabular-nums">{pct === null ? "—" : `${pct}%`}</span>
          <span className="text-[11px] text-muted-foreground">{isLimit ? "of limit" : "of target"}</span>
        </ProgressRing>

        <div className="min-w-0 flex-1 space-y-3">
          <p className={cn("text-sm font-medium", exceeded && "text-rose-600 dark:text-rose-400")}>{status}</p>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label={`Total · ${rangeLabel}`} value={format(total, unit)} />
            <Stat label="Daily average" value={format(average, unit)} />
            <Stat
              label={isLimit ? "Daily limit" : "Daily target"}
              value={target ? format(target.value, unit) : "—"}
              hint={target?.source === "default" ? "Default · set yours in Settings" : undefined}
            />
            <Stat
              label={exceeded ? "Over" : isLimit ? "Left under limit" : "Remaining"}
              value={progress ? format(exceeded ? progress.over : progress.remaining, unit) : "—"}
              tone={exceeded ? "over" : undefined}
            />
          </dl>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "over" }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-lg font-semibold tracking-tight tabular-nums", tone === "over" && "text-rose-600 dark:text-rose-400")}>
        {value}
      </dd>
      {hint ? <p className="truncate text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
