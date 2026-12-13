import type { Metadata } from "next";

import { BodyMetricDialog } from "@/components/health/body-metric-dialog";
import { HealthHeader } from "@/components/health/health-header";
import { WeightDetailView } from "@/components/health/weight-detail-view";
import { calculateBmi } from "@/lib/health/calculations";
import { HEALTH_RANGE_LABELS, type HealthGoal } from "@/lib/health/constants";
import { getBodyMetricsInRange, getHealthProfile, getLatestBodyMetric, getWeightHistory } from "@/lib/health/data";
import { rangeBounds } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { movingAverage, rangePaceSummary } from "@/lib/health/progress";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";
import { recalcHint, toPrefill, toWeightRow } from "@/lib/health/view-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.weight.label };

// Progress toward the target weight over the selected range (spec 3 HT-METRIC-04).
export default async function HealthWeightPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { range } = parseHealthRange((await searchParams).range);
  const today = await getHealthToday();
  const { from, to } = rangeBounds(range, today);

  const [profile, latest, { metrics, before }, history] = await Promise.all([
    getHealthProfile(),
    getLatestBodyMetric(),
    getBodyMetricsInRange(from, to),
    getWeightHistory(),
  ]);

  const goal = (profile?.goal ?? "maintain") as HealthGoal;
  const targetWeightKg = profile?.targetWeightKg ?? null;
  const points = metrics.map((metric) => ({ date: metric.logDate, weightKg: metric.weightKg }));
  // Averages use the full history so the first days of a range aren't
  // averaged over a partial window.
  const average = movingAverage(history).filter((point) => point.date >= from && point.date <= to);
  const latestRow = latest ? toWeightRow(latest) : null;

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.weight.label}
        description={HEALTH_METRICS.weight.description}
        actions={latest ? <BodyMetricDialog today={today} latest={toPrefill(latest)} /> : undefined}
      />
      <WeightDetailView
        data={{
          today,
          rangeLabel: HEALTH_RANGE_LABELS[range],
          rows: metrics.map(toWeightRow),
          before: before ? toWeightRow(before) : null,
          latest: latestRow,
          average,
          goal,
          targetWeightKg,
          bmi: latest && profile ? calculateBmi(latest.weightKg, profile.heightCm) : null,
          paceSummary: profile
            ? rangePaceSummary(points, { goal, targetWeightKg, weeklyRateKg: profile.weeklyRateKg })
            : null,
          recalc: profile ? recalcHint(profile, today) : null,
        }}
      />
    </>
  );
}
