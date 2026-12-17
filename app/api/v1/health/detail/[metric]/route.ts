import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { calculateBmi } from "@/lib/health/calculations";
import { HealthValidationError } from "@/lib/health/errors";
import type { HealthGoal } from "@/lib/health/constants";
import { mergeableStepEntries, parseActivityTypeFilter, stepHistoryFrom, stepTarget, summarizeActivity, summarizeSteps } from "@/lib/health/activity";
import {
  getActivityLogsForUser,
  getBodyMetricsInRangeForUser,
  getBurnWeightForUser,
  getHealthProfileForUser,
  getLatestBodyMetricForUser,
  getNutritionEntriesForUser,
  getRecentFoodsForUser,
  getWaterLogsForUser,
  getWeightHistoryForUser,
} from "@/lib/health/data";
import { addDaysIso } from "@/lib/health/dates";
import {
  dailySeries,
  isNutritionMetric,
  microCoverage,
  microReferencesForProfile,
  NUTRITION_METRIC_RULES,
  nutrientTarget,
  summarizeNutrition,
  topContributors,
  trailingAverage,
} from "@/lib/health/nutrition";
import { movingAverage, rangePaceSummary, SMOOTHING_DAYS, SMOOTHING_MIN_SPAN_DAYS } from "@/lib/health/progress";
import { recalcHint, toWeightRow } from "@/lib/health/view-data";
import { resolveHealthView } from "@/lib/health/view-range";
import { summarizeWater, waterTarget } from "@/lib/health/water";

export const dynamic = "force-dynamic";

const query = z.object({
  range: z.string().optional(),
  date: z.string().optional(),
  // Activity only: the workout type filter (`?type=` on the web page).
  type: z.string().optional(),
});

type OtherMetric = "micros" | "water" | "steps" | "activity" | "weight";

// The data behind each detail page, for `range` and `date` as on the web:
//   calories, carbs, sugar, protein, fat, fiber  the nutrient's summary, daily
//     series, moving average, target and top foods
//   micros    coverage of the 11 vitamins and minerals
//   water, steps, activity, weight  the page's own summary
// "Today" comes from X-Timezone. Each summary comes from the same lib function
// the web page calls, so the numbers match.
export const GET = apiHandler({
  query,
  handler: async ({ user, query, params, today }) => {
    const metric = params.metric;
    const view = resolveHealthView(query, today);
    const { from, to, days, rangeLabel } = view;
    const userId = user.id;
    const window = { range: view.range, today, anchor: view.anchor, from, to, days, label: rangeLabel };

    if (isNutritionMetric(metric)) {
      const smoothing = days >= SMOOTHING_MIN_SPAN_DAYS;
      const fetchFrom = smoothing ? addDaysIso(from, -(SMOOTHING_DAYS - 1)) : from;
      const [profile, rows, recentFoods] = await Promise.all([
        getHealthProfileForUser(userId),
        getNutritionEntriesForUser(userId, fetchFrom, to),
        getRecentFoodsForUser(userId),
      ]);
      const { nutrient, unit, overIsBad } = NUTRITION_METRIC_RULES[metric];
      const summary = summarizeNutrition(rows, from, to);
      const series = dailySeries(rows, nutrient, from, to);
      return {
        metric,
        view: window,
        unit,
        target: nutrientTarget(metric, profile ?? {}),
        overIsBad,
        summary,
        series,
        average: smoothing
          ? trailingAverage(dailySeries(rows, nutrient, fetchFrom, to), SMOOTHING_DAYS).filter((point) => point.date >= from)
          : null,
        topFoods: topContributors(
          rows.filter((row) => row.logDate >= from && row.logDate <= to),
          nutrient,
          5,
        ),
        entries: rows.filter((row) => row.logDate >= from && row.logDate <= to),
        recentFoods,
        profileWeightKg: profile?.currentWeightKg ?? null,
      };
    }

    switch (metric as OtherMetric) {
      case "micros": {
        const [profile, rows] = await Promise.all([getHealthProfileForUser(userId), getNutritionEntriesForUser(userId, from, to)]);
        const summary = summarizeNutrition(rows, from, to);
        const coverage = microCoverage(summary.totals, days, microReferencesForProfile(profile, today));
        return {
          metric,
          view: window,
          summary,
          // Each nutrient with its three biggest food sources, as the web page lists them.
          coverage: { ...coverage, rows: coverage.rows.map((row) => ({ ...row, sources: topContributors(rows, row.key, 3) })) },
        };
      }
      case "water": {
        const [profile, rows] = await Promise.all([getHealthProfileForUser(userId), getWaterLogsForUser(userId, from, to)]);
        const target = waterTarget(profile);
        return { metric, view: window, target, summary: summarizeWater(rows, from, to, target.value), entries: rows };
      }
      case "steps": {
        const historyFrom = stepHistoryFrom(from, to);
        const [profile, rows, burnWeight] = await Promise.all([
          getHealthProfileForUser(userId),
          getActivityLogsForUser(userId, historyFrom, to),
          getBurnWeightForUser(userId),
        ]);
        const target = stepTarget(profile);
        return {
          metric,
          view: window,
          target,
          burnWeight,
          summary: summarizeSteps(rows, from, to, target.value, historyFrom),
          mergeable: mergeableStepEntries(rows, today),
        };
      }
      case "activity": {
        const historyFrom = stepHistoryFrom(from, to);
        const [rows, burnWeight] = await Promise.all([getActivityLogsForUser(userId, historyFrom, to), getBurnWeightForUser(userId)]);
        return {
          metric,
          view: window,
          burnWeight,
          summary: summarizeActivity(rows, from, to, parseActivityTypeFilter(query.type)),
        };
      }
      case "weight": {
        const [profile, latest, { metrics, before }, history] = await Promise.all([
          getHealthProfileForUser(userId),
          getLatestBodyMetricForUser(userId),
          getBodyMetricsInRangeForUser(userId, from, to),
          getWeightHistoryForUser(userId),
        ]);
        const goal = (profile?.goal ?? "maintain") as HealthGoal;
        const targetWeightKg = profile?.targetWeightKg ?? null;
        const points = metrics.map((row) => ({ date: row.logDate, weightKg: row.weightKg }));
        return {
          metric,
          view: window,
          rows: metrics.map(toWeightRow),
          before: before ? toWeightRow(before) : null,
          latest: latest ? toWeightRow(latest) : null,
          average: movingAverage(history).filter((point) => point.date >= from && point.date <= to),
          goal,
          targetWeightKg,
          bmi: latest && profile ? calculateBmi(latest.weightKg, profile.heightCm) : null,
          paceSummary: profile ? rangePaceSummary(points, { goal, targetWeightKg, weeklyRateKg: profile.weeklyRateKg }) : null,
          recalc: profile ? recalcHint(profile, today) : null,
        };
      }
      default:
        throw new HealthValidationError("not_found", "That page doesn't exist.");
    }
  },
});
