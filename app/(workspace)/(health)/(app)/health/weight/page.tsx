import type { Metadata } from "next";

import { HealthAddButton } from "@/components/health/health-add-button";
import { HealthHeader } from "@/components/health/health-header";
import { WeightDetailView } from "@/components/health/weight-detail-view";
import { calculateBmi } from "@/lib/health/calculations";
import { type HealthGoal } from "@/lib/health/constants";
import { getBodyMetricsInRange, getHealthProfile, getLatestBodyMetric, getWeightHistory } from "@/lib/health/data";
import { getHealthTimeZone } from "@/lib/health/today";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { movingAverage, rangePaceSummary } from "@/lib/health/progress";
import { getHealthView } from "@/lib/health/view-range";
import { recalcHint, toWeightRow } from "@/lib/health/view-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.weight.label };

// Progress toward the target weight over the selected range (spec 3 HT-METRIC-04).
export default async function HealthWeightPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { today, from, to, rangeLabel } = await getHealthView(await searchParams);

  const [profile, latest, { metrics, before }, history, timeZone] = await Promise.all([
    getHealthProfile(),
    getLatestBodyMetric(),
    getBodyMetricsInRange(from, to),
    getWeightHistory(),
    getHealthTimeZone(),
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
        actions={latest ? <HealthAddButton metric="weight" /> : undefined}
      />
      <WeightDetailView
        data={{
          today,
          timeZone,
          rangeLabel,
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
