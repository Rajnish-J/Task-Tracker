import { apiHandler } from "@/lib/api/handler";
import { dateRangeQuery, healthBody, healthClock, rangeFor, withoutSealed } from "@/lib/api/health";
import { getBodyMetricsInRangeForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { resolveLoggedAt } from "@/lib/health/log-time";
import { saveBodyMetricCore } from "@/lib/health/mutations";
import { bodyMetricSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Weigh-ins in the range (oldest first) plus the last one before it.
export const GET = apiHandler({
  query: dateRangeQuery,
  handler: async ({ user, query, today }) => {
    const { from, to } = rangeFor(query, today);
    const { metrics, before } = await getBodyMetricsInRangeForUser(user.id, from, to);
    return { metrics: metrics.map((row) => withoutSealed(row)), before: withoutSealed(before) };
  },
});

// One weigh-in per day: a second save on the same date updates it. Body:
// { logDate, weightKg, time?, bodyFatPct?, waistCm?, chestCm?, hipCm?, notes? }.
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body }) => {
    const { today, timeZone, latest } = healthClock(request);
    const values = bodyMetricSchema(latest).parse(body);
    const when = resolveLoggedAt({ logDate: values.logDate, time: values.time, today, timeZone });
    if (!when.ok) throw new HealthValidationError("invalid", when.message, { time: when.message });
    const saved = await saveBodyMetricCore(user.id, values, when.loggedAt);
    return { ...saved, metric: withoutSealed(saved.metric) };
  },
});
