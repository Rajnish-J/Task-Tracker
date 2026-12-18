import { apiHandler } from "@/lib/api/handler";
import { withoutSealed } from "@/lib/api/health";
import { getHealthProfileForUser, getLatestBodyMetricForUser } from "@/lib/health/data";
import { recalcHint } from "@/lib/health/view-data";
import { storedTargets } from "@/lib/health/calculations";

export const dynamic = "force-dynamic";

// The profile, its stored targets, the latest weigh-in and (when the weight has
// moved enough) the "Recalculate targets?" hint. `profile` is null before
// onboarding, which is how the app knows to show it.
export const GET = apiHandler({
  handler: async ({ user, today }) => {
    const [profile, latestMetric] = await Promise.all([getHealthProfileForUser(user.id), getLatestBodyMetricForUser(user.id)]);
    if (!profile) return { profile: null, targets: null, latestMetric: null, recalc: null };
    return {
      profile: withoutSealed(profile),
      targets: storedTargets(profile),
      latestMetric: withoutSealed(latestMetric),
      recalc: recalcHint(profile, today),
    };
  },
});

