import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { withoutSealed } from "@/lib/api/health";
import { HEALTH_PROFILE_DEFAULTS, type HealthGoal } from "@/lib/health/constants";
import { dashboardCards } from "@/lib/health/dashboard-cards";
import {
  getDailyInsightTotalsForUser,
  getHealthDashboardDataForUser,
  getHealthProfileForUser,
  getHealthRecentActivityForUser,
  getWeightHistoryForUser,
} from "@/lib/health/data";
import { addDaysIso } from "@/lib/health/dates";
import { buildInsights, goalProgress, INSIGHT_WINDOW_DAYS } from "@/lib/health/progress";
import { resolveHealthView } from "@/lib/health/view-range";

export const dynamic = "force-dynamic";

const query = z.object({ range: z.string().optional(), date: z.string().optional() });

// Everything the dashboard screen shows, computed as the web page computes it:
// the range's data and cards, goal progress, insights over the last
// INSIGHT_WINDOW_DAYS and the newest logs. "Today" comes from X-Timezone.
// An unknown `range` or a `date` that isn't a past day falls back to the
// defaults (7 days, today), as on the web.
export const GET = apiHandler({
  query,
  handler: async ({ user, query, today }) => {
    const { range, anchor, from, to, days, rangeLabel } = resolveHealthView(query, today);
    const insightFrom = addDaysIso(today, -(INSIGHT_WINDOW_DAYS - 1));
    const [data, profile, history, daily, recent] = await Promise.all([
      getHealthDashboardDataForUser(user.id, today, range, anchor),
      getHealthProfileForUser(user.id),
      getWeightHistoryForUser(user.id),
      getDailyInsightTotalsForUser(user.id, insightFrom, today),
      getHealthRecentActivityForUser(user.id, today),
    ]);

    const progress = goalProgress(
      {
        goal: (profile?.goal ?? HEALTH_PROFILE_DEFAULTS.goal) as HealthGoal,
        targetWeightKg: profile?.targetWeightKg ?? null,
        weeklyRateKg: profile?.weeklyRateKg ?? HEALTH_PROFILE_DEFAULTS.weeklyRateKg,
      },
      history,
    );
    const insights = buildInsights(daily, {
      calorieTarget: profile?.calorieTarget ?? null,
      stepTarget: profile?.stepTarget ?? HEALTH_PROFILE_DEFAULTS.stepTarget,
      waterTargetMl: profile?.waterTargetMl ?? HEALTH_PROFILE_DEFAULTS.waterTargetMl,
    });

    return {
      view: { range, today, anchor, from, to, days, label: rangeLabel },
      data,
      cards: data.hasLogs ? dashboardCards(data) : [],
      progress,
      insights,
      insightWindowDays: INSIGHT_WINDOW_DAYS,
      recent: { ...recent, latestWeighIn: withoutSealed(recent.latestWeighIn) },
    };
  },
});
