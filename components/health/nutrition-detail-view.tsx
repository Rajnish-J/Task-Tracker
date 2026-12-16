import { AlertTriangle, Info } from "lucide-react";

import { HealthHeader } from "@/components/health/health-header";
import { HealthAddButton } from "@/components/health/health-add-button";
import { RepeatMealsButton } from "@/components/health/repeat-meals-button";
import { NutritionEntriesTable } from "@/components/health/nutrition-entries-table";
import { NutritionMetricSummary } from "@/components/health/nutrition-metric-summary";
import { NutritionTrendChart } from "@/components/health/nutrition-trend-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HEALTH_LIMITS, HEALTH_RANGE_LABELS, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, type MealType } from "@/lib/health/constants";
import { getHealthProfile, getNutritionEntries, getRecentFoods, type NutritionEntryWithFood } from "@/lib/health/data";
import { addDaysIso, rangeBounds } from "@/lib/health/dates";
import { HEALTH_ACCENT_CLASSES, HEALTH_METRICS, type HealthAccent } from "@/lib/health/metrics";
import type { NutrientKey, Nutrients } from "@/lib/health/nutrients";
import {
  dailySeries,
  NUTRITION_METRIC_RULES,
  nutrientTarget,
  pctOfCalories,
  proteinPerKg,
  summarizeNutrition,
  topContributors,
  trailingAverage,
  type Contributor,
  type NutritionMetric,
} from "@/lib/health/nutrition";
import { SMOOTHING_DAYS, SMOOTHING_MIN_SPAN_DAYS } from "@/lib/health/progress";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthTimeZone, getHealthToday } from "@/lib/health/today";
import { cn } from "@/lib/utils";

// One template for the six macro pages (spec 5 HT-NUTRI-03/04): header with
// metric tabs and "+ Add food", hero against the daily target, the daily
// chart, per-metric extras, top contributing foods and the editable entries
// list. Everything is derived from one set of entry rows, so the numbers on a
// page always agree with each other and with the dashboard.

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const NUTRITION = HEALTH_LIMITS.nutrition;

const COPY: Record<NutritionMetric, { chart: string; note?: string }> = {
  calories: {
    chart: "Calories eaten each day. Water and workouts don't change this number; calories burned are on the Activity page.",
  },
  carbs: {
    chart: "Carbohydrates each day.",
    note: "Carbs include sugar and fiber, so foods on the Sugar and Fiber pages count here too.",
  },
  sugar: {
    chart: "Sugar each day against your limit.",
    note: "This counts all sugars in your food, natural and added. The 10%-of-calories guideline is meant for added sugar, so fruit and milk can push it up without being a concern.",
  },
  protein: { chart: "Protein each day." },
  fat: { chart: "Total fat each day.", note: "20–35% of calories from fat is the usual range for adults." },
  fiber: { chart: "Fiber each day.", note: "Fiber has no upper limit, so going past the target is fine." },
};

export async function NutritionDetailPage({ metric, searchParams }: { metric: NutritionMetric; searchParams: SearchParams }) {
  const { range } = parseHealthRange((await searchParams).range);
  const today = await getHealthToday();
  const { from, to, days } = rangeBounds(range, today);
  const smoothing = days >= SMOOTHING_MIN_SPAN_DAYS;
  // Fetch the six days before the range too, so the first days' moving
  // average isn't taken over a partial week.
  const fetchFrom = smoothing ? addDaysIso(from, -(SMOOTHING_DAYS - 1)) : from;

  const [profile, rows, recentFoods, timeZone] = await Promise.all([
    getHealthProfile(),
    getNutritionEntries(fetchFrom, to),
    getRecentFoods(),
    getHealthTimeZone(),
  ]);

  const config = HEALTH_METRICS[metric];
  return (
    <>
      <HealthHeader
        title={config.label}
        description={config.description}
        tabs="nutrition"
        actions={
          metric === "calories" ? (
            <>
              <RepeatMealsButton today={today} />
              <HealthAddButton metric={metric} />
            </>
          ) : (
            <HealthAddButton metric={metric} />
          )
        }
      />
      <NutritionDetailView
        metric={metric}
        rows={rows}
        from={from}
        to={to}
        days={days}
        fetchFrom={fetchFrom}
        smoothing={smoothing}
        today={today}
        rangeLabel={HEALTH_RANGE_LABELS[range]}
        recentFoods={recentFoods}
        profile={profile}
        timeZone={timeZone}
      />
    </>
  );
}

function NutritionDetailView({
  metric,
  rows,
  from,
  to,
  days,
  fetchFrom,
  smoothing,
  today,
  rangeLabel,
  recentFoods,
  profile,
  timeZone,
}: {
  metric: NutritionMetric;
  rows: NutritionEntryWithFood[];
  from: string;
  to: string;
  days: number;
  fetchFrom: string;
  smoothing: boolean;
  today: string;
  rangeLabel: string;
  recentFoods: Awaited<ReturnType<typeof getRecentFoods>>;
  profile: Awaited<ReturnType<typeof getHealthProfile>>;
  timeZone: string | null;
}) {
  const config = HEALTH_METRICS[metric];
  const rule = NUTRITION_METRIC_RULES[metric];
  const { nutrient, unit } = rule;
  const summary = summarizeNutrition(rows, from, to);
  const inRange = rows.filter((row) => row.logDate >= from && row.logDate <= to);
  const target = nutrientTarget(metric, profile ?? {});
  const series = dailySeries(rows, nutrient, from, to);
  const average = smoothing
    ? trailingAverage(dailySeries(rows, nutrient, fetchFrom, to), SMOOTHING_DAYS).filter((point) => point.date >= from)
    : null;
  const overDays = target && rule.overIsBad ? series.filter((point) => point.value > target.value).length : 0;
  const totals = summary.totals;
  const copy = COPY[metric];

  return (
    <div className="space-y-6">
      <NutritionMetricSummary
        label={config.label}
        unit={unit}
        accent={config.accent}
        total={totals[nutrient]}
        days={days}
        rangeLabel={rangeLabel}
        singleDay={days === 1}
        target={target}
        overIsBad={rule.overIsBad}
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="bg-card/80 backdrop-blur lg:col-span-3">
          <CardHeader>
            <CardTitle>Daily {config.label.toLowerCase()}</CardTitle>
            <CardDescription>
              {copy.chart}
              {overDays > 0 ? (
                <span className="text-rose-600 dark:text-rose-400">
                  {" "}
                  {overDays} of {days} day{days === 1 ? "" : "s"} over {target?.kind === "limit" ? "the limit" : "target"}.
                </span>
              ) : null}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {summary.daysLogged > 0 ? (
              <NutritionTrendChart
                series={series}
                average={average}
                target={target?.value ?? null}
                kind={target?.kind ?? "target"}
                overIsBad={rule.overIsBad}
                unit={unit}
                label={config.label}
                accent={config.accent}
              />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">No meals logged in this range yet.</p>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <MetricExtras
            metric={metric}
            totals={totals}
            mealTotals={summary.mealTotals}
            days={days}
            profileWeightKg={profile?.currentWeightKg ?? null}
            band={target?.band}
          />
          <ContributorsCard
            title={metric === "sugar" ? "Biggest sugar sources" : "Top foods"}
            items={topContributors(inRange, nutrient, 5)}
            unit={unit}
            accent={config.accent}
          />
          {copy.note ? <Note>{copy.note}</Note> : null}
        </div>
      </div>

      <NutritionEntriesTable
        days={summary.days}
        nutrient={nutrient}
        unit={unit}
        today={today}
        recentFoods={recentFoods}
        rangeLabel={rangeLabel}
        timeZone={timeZone}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Per-metric extras
// ---------------------------------------------------------------------------

function MetricExtras({
  metric,
  totals,
  mealTotals,
  days,
  profileWeightKg,
  band,
}: {
  metric: NutritionMetric;
  totals: Nutrients;
  mealTotals: Record<MealType, Nutrients>;
  days: number;
  profileWeightKg: number | null;
  band?: [number, number];
}) {
  const kcal = totals.calories;
  const KCAL = NUTRITION.kcalPerGram;

  switch (metric) {
    case "calories":
      return <MealSplitCard title="By meal" mealTotals={mealTotals} nutrient="calories" unit="kcal" accent="amber" />;
    case "carbs": {
      const pct = pctOfCalories(totals.carbsG, KCAL.carbs, kcal);
      const [lo, hi] = NUTRITION.carbPctRange;
      return (
        <PctOfCaloriesCard
          label="Carbs"
          pct={pct}
          band={[lo, hi]}
          detail={band ? `${lo}–${hi}% of your calorie target is ${band[0]}–${band[1]} g a day.` : undefined}
        />
      );
    }
    case "sugar": {
      const pct = pctOfCalories(totals.sugarG, KCAL.carbs, kcal);
      return <PctOfCaloriesCard label="Sugar" pct={pct} warnAbove={NUTRITION.sugarPctWarn} detail="Keep added sugar under 10% of calories." />;
    }
    case "protein": {
      const perKg = proteinPerKg(totals.proteinG / Math.max(1, days), profileWeightKg);
      return (
        <>
          <MealSplitCard
            title="By meal"
            mealTotals={mealTotals}
            nutrient="proteinG"
            unit="g"
            accent="red"
            hint={proteinSpreadHint(mealTotals)}
          />
          {perKg !== null ? (
            <Note>
              {perKg.toFixed(1)} g per kg of body weight per day. 0.8 g/kg is the adult minimum; active people often aim for
              1.2–1.6.
            </Note>
          ) : null}
        </>
      );
    }
    case "fat":
      return (
        <>
          <PctOfCaloriesCard label="Fat" pct={pctOfCalories(totals.fatG, KCAL.fat, kcal)} band={[20, 35]} />
          <FatSplitCard fat={totals.fatG} saturated={totals.saturatedFatG} trans={totals.transFatG} />
        </>
      );
    case "fiber":
      return null;
  }
}

function proteinSpreadHint(mealTotals: Record<MealType, Nutrients>): string | undefined {
  const values = MEAL_TYPE_ORDER.map((type) => ({ type, value: mealTotals[type].proteinG }));
  const total = values.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return undefined;
  const top = values.reduce((best, item) => (item.value > best.value ? item : best));
  if (values.filter((item) => item.value > 0).length < 2 || top.value / total > 0.5) {
    return `Most of your protein comes at ${MEAL_TYPE_LABELS[top.type].toLowerCase()}. Spreading it across meals (20–40 g each) helps your body use it.`;
  }
  return "Nicely spread across your meals.";
}

function formatValue(value: number, unit: string): string {
  const decimals = unit === "kcal" ? 0 : 1;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(value)} ${unit}`;
}

function MealSplitCard({
  title,
  mealTotals,
  nutrient,
  unit,
  accent,
  hint,
}: {
  title: string;
  mealTotals: Record<MealType, Nutrients>;
  nutrient: NutrientKey;
  unit: string;
  accent: HealthAccent;
  hint?: string;
}) {
  const total = MEAL_TYPE_ORDER.reduce((sum, type) => sum + mealTotals[type][nutrient], 0);
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        {hint ? <CardDescription>{hint}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-2.5">
        {MEAL_TYPE_ORDER.map((type) => {
          const value = mealTotals[type][nutrient];
          const share = total > 0 ? value / total : 0;
          return (
            <div key={type} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span>{MEAL_TYPE_LABELS[type]}</span>
                <span className="tabular-nums text-muted-foreground">
                  {formatValue(value, unit)}
                  <span className="ml-1.5 inline-block w-9 text-right text-xs">{total > 0 ? `${Math.round(share * 100)}%` : "—"}</span>
                </span>
              </div>
              <Bar share={share} className={HEALTH_ACCENT_CLASSES[accent].solid} label={`${MEAL_TYPE_LABELS[type]} share`} />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function PctOfCaloriesCard({
  label,
  pct,
  band,
  warnAbove,
  detail,
}: {
  label: string;
  pct: number | null;
  band?: [number, number];
  warnAbove?: number;
  detail?: string;
}) {
  const outside = pct !== null && band ? pct < band[0] || pct > band[1] : false;
  const warn = pct !== null && warnAbove !== undefined && pct > warnAbove;
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="text-sm">Share of calories</CardTitle>
        <CardDescription>
          {band ? `Usual range ${band[0]}–${band[1]}%.` : warnAbove !== undefined ? `Guideline: under ${warnAbove}%.` : null}{" "}
          {detail}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className={cn("text-2xl font-semibold tabular-nums", (warn || outside) && "text-rose-600 dark:text-rose-400")}>
          {pct === null ? "—" : `${Math.round(pct)}%`}
          <span className="ml-1.5 text-sm font-normal text-muted-foreground">of calories from {label.toLowerCase()}</span>
        </p>
        <div className="relative h-2 overflow-hidden rounded-full bg-muted">
          {band ? (
            <div
              className="absolute inset-y-0 bg-emerald-500/25"
              style={{ left: `${band[0]}%`, width: `${band[1] - band[0]}%` }}
              aria-hidden
            />
          ) : null}
          {warnAbove !== undefined ? (
            <div className="absolute inset-y-0 right-0 bg-rose-500/20" style={{ left: `${warnAbove}%` }} aria-hidden />
          ) : null}
          {pct !== null ? (
            <div
              className={cn("absolute inset-y-0 w-1 rounded-full", warn || outside ? "bg-rose-500" : "bg-foreground/70")}
              style={{ left: `calc(${Math.min(100, pct)}% - 2px)` }}
              aria-hidden
            />
          ) : null}
        </div>
        {pct === null ? <p className="text-xs text-muted-foreground">Log a meal to see the share.</p> : null}
      </CardContent>
    </Card>
  );
}

function FatSplitCard({ fat, saturated, trans }: { fat: number; saturated: number; trans: number }) {
  const unsaturated = Math.max(0, fat - saturated - trans);
  const parts = [
    { label: "Unsaturated", value: unsaturated, className: "bg-orange-400 dark:bg-orange-300" },
    { label: "Saturated", value: saturated, className: "bg-orange-600 dark:bg-orange-500" },
    { label: "Trans", value: trans, className: "bg-rose-600 dark:bg-rose-500" },
  ];
  const satPct = fat > 0 ? (saturated / fat) * 100 : null;
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="text-sm">Type of fat</CardTitle>
        <CardDescription>
          {satPct === null ? "Log a meal to see the split." : `${Math.round(satPct)}% of your fat is saturated.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label="Fat split">
          {fat > 0
            ? parts.map((part) => (
                <div key={part.label} className={part.className} style={{ width: `${(part.value / fat) * 100}%` }} />
              ))
            : null}
        </div>
        <dl className="grid grid-cols-3 gap-2 text-xs">
          {parts.map((part) => (
            <div key={part.label}>
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                <span className={cn("size-2 rounded-full", part.className)} aria-hidden />
                {part.label}
              </dt>
              <dd className="font-medium tabular-nums">{formatValue(part.value, "g")}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function ContributorsCard({
  title,
  items,
  unit,
  accent,
}: {
  title: string;
  items: Contributor[];
  unit: string;
  accent: HealthAccent;
}) {
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription>
          {items.length === 0 ? "Foods you log will show up here." : "Summed across every entry in this range."}
        </CardDescription>
      </CardHeader>
      {items.length > 0 ? (
        <CardContent>
          <ol className="space-y-2.5">
            {items.map((item, index) => (
              <li key={`${item.foodName}-${item.brand ?? ""}`} className="space-y-1">
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="w-4 shrink-0 text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {item.foodName}
                    {item.brand ? <span className="text-muted-foreground"> · {item.brand}</span> : null}
                    {item.entries > 1 ? <span className="text-xs text-muted-foreground"> ×{item.entries}</span> : null}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatValue(item.value, unit)}</span>
                </div>
                <Bar share={item.share} className={HEALTH_ACCENT_CLASSES[accent].solid} label={`${Math.round(item.share * 100)}% of total`} />
              </li>
            ))}
          </ol>
        </CardContent>
      ) : null}
    </Card>
  );
}

function Bar({ share, className, label }: { share: number; className: string; label: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={label}>
      <div className={cn("h-full rounded-full", className)} style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
    </div>
  );
}

export function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <p className="flex gap-2 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
      <Icon className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

