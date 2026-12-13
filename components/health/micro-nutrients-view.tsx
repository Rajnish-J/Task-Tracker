import { ChevronDown } from "lucide-react";

import { HealthHeader } from "@/components/health/health-header";
import { MealLogDialog } from "@/components/health/meal-log-dialog";
import { Note } from "@/components/health/nutrition-detail-view";
import { ProgressRing } from "@/components/health/progress-ring";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HEALTH_RANGE_LABELS } from "@/lib/health/constants";
import { getHealthProfile, getNutritionEntries, getRecentFoods } from "@/lib/health/data";
import { rangeBounds } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import {
  MICRO_STATUS_LABELS,
  microCoverage,
  microReferencesForProfile,
  summarizeNutrition,
  topContributors,
  type MicroRow,
  type MicroStatus,
  type NutritionEntryRow,
} from "@/lib/health/nutrition";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";
import { cn } from "@/lib/utils";

// The 11 tracked vitamins and minerals against the reference intake for the
// user's sex and age (spec 5 HT-NUTRI-05). Multi-day ranges compare the daily
// average. The dashboard's Micros card (spec 8) calls the same microCoverage,
// so its percentage matches this page.

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_CLASSES: Record<MicroStatus, string> = {
  low: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  on_track: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  high: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

const unitLabel = (unit: "mg" | "mcg") => (unit === "mcg" ? "µg" : "mg");

function formatAmount(value: number, unit: "mg" | "mcg"): string {
  const decimals = value >= 100 ? 0 : 1;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(value)} ${unitLabel(unit)}`;
}

export async function MicroNutrientsPage({ searchParams }: { searchParams: SearchParams }) {
  const { range } = parseHealthRange((await searchParams).range);
  const today = await getHealthToday();
  const { from, to, days } = rangeBounds(range, today);
  const [profile, rows, recentFoods] = await Promise.all([
    getHealthProfile(),
    getNutritionEntries(from, to),
    getRecentFoods(),
  ]);

  const summary = summarizeNutrition(rows, from, to);
  const coverage = microCoverage(summary.totals, days, microReferencesForProfile(profile, today));
  const config = HEALTH_METRICS.micros;

  return (
    <>
      <HealthHeader
        title={config.label}
        description={config.description}
        tabs="nutrition"
        actions={<MealLogDialog today={today} recentFoods={recentFoods} deepLink />}
      />
      <div className="space-y-6">
        <Card className="bg-card/80 backdrop-blur">
          <CardContent className="flex flex-col gap-5 p-4 sm:flex-row sm:items-center">
            <ProgressRing
              value={coverage.met / coverage.total}
              className="text-teal-600 dark:text-teal-400"
              label={`${coverage.met} of ${coverage.total} nutrients met`}
            >
              <span className="text-xl font-semibold tabular-nums">
                {coverage.met}/{coverage.total}
              </span>
              <span className="text-[11px] text-muted-foreground">met</span>
            </ProgressRing>
            <div className="space-y-1.5">
              <p className="text-lg font-semibold">{`${coverage.met} of ${coverage.total} met · ${coverage.pct}% coverage`}</p>
              <p className="text-sm text-muted-foreground">
                {days === 1 ? "Today's intake" : `Daily average · ${HEALTH_RANGE_LABELS[range]}`} against the recommended
                amount for your {profile ? "sex and age" : "profile (defaults: 19–30)"}.
                {summary.daysLogged === 0 ? " Nothing logged yet, so everything reads 0." : null}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card/80 backdrop-blur">
          <CardHeader>
            <CardTitle>Vitamins and minerals</CardTitle>
            <CardDescription>Open a row to see which foods supplied it.</CardDescription>
          </CardHeader>
          <CardContent className="px-3 sm:px-6">
            <ul className="divide-y">
              {coverage.rows.map((row) => (
                <MicroRowItem key={row.key} row={row} rows={rows} />
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="grid gap-3 md:grid-cols-2">
          <Note>
            Values are estimates from the food catalog and are not medical advice. Some foods list few micronutrients, so totals
            can read low even when your diet is fine. For example, vitamin B12 is mostly found in animal foods and may read low
            on a vegetarian day.
          </Note>
          <Note>
            References are the US Dietary Reference Intakes (RDA, or AI for sodium and potassium). Pregnancy, breastfeeding and
            athletic needs aren&apos;t covered.
          </Note>
        </div>
      </div>
    </>
  );
}

function MicroRowItem({ row, rows }: { row: MicroRow; rows: NutritionEntryRow[] }) {
  const sources = topContributors(rows, row.key, 3);
  const limit = row.upperLimit;
  // Sodium is a ceiling: draw the bar against its limit; others against the
  // RDA (capped at 100%, with a marker for the upper limit when one applies).
  const scale = row.limitFirst && limit ? limit : row.rda;
  const fill = scale > 0 ? Math.min(1, row.dailyAverage / scale) : 0;
  const rdaMark = row.limitFirst && limit ? row.rda / limit : null;

  return (
    <li>
      <details className="group py-3">
        <summary className="flex cursor-pointer list-none flex-col gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex-row sm:items-center sm:gap-4 [&::-webkit-details-marker]:hidden">
          <div className="flex items-center gap-2 sm:w-40 sm:shrink-0">
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            <span className="text-sm font-medium">{row.label}</span>
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="relative h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full",
                  row.status === "high" ? "bg-rose-500" : row.status === "on_track" ? "bg-emerald-500" : "bg-amber-500",
                )}
                style={{ width: `${fill * 100}%` }}
              />
              {rdaMark !== null ? (
                <span className="absolute inset-y-0 w-0.5 bg-foreground/40" style={{ left: `${rdaMark * 100}%` }} aria-hidden />
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatAmount(row.dailyAverage, row.unit)} of {formatAmount(row.rda, row.unit)}
              {row.limitFirst && limit ? ` minimum · stay under ${formatAmount(limit, row.unit)}` : ` · ${Math.round(row.pct)}%`}
              {!row.limitFirst && limit && row.status === "high" ? ` · above the ${formatAmount(limit, row.unit)} upper limit` : null}
            </p>
          </div>
          <Badge variant="outline" className={cn("w-fit shrink-0", STATUS_CLASSES[row.status])}>
            {MICRO_STATUS_LABELS[row.status]}
          </Badge>
        </summary>
        <div className="mt-2 pl-6 text-xs text-muted-foreground">
          {sources.length === 0 ? (
            <p>No logged food in this range lists any {row.label.toLowerCase()}.</p>
          ) : (
            <ol className="space-y-1">
              {sources.map((source) => (
                <li key={`${source.foodName}-${source.brand ?? ""}`} className="flex justify-between gap-3">
                  <span className="truncate">
                    {source.foodName}
                    {source.brand ? ` · ${source.brand}` : ""}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatAmount(source.value, row.unit)} · {Math.round(source.share * 100)}%
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </details>
    </li>
  );
}
