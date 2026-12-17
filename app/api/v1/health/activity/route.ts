import { apiHandler } from "@/lib/api/handler";
import { activityWarnings, dateRangeQuery, healthBody, healthClock, rangeFor } from "@/lib/api/health";
import { getActivityLogsForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { resolveLoggedAt } from "@/lib/health/log-time";
import { addActivityCore } from "@/lib/health/mutations";
import { activityLogSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Steps entries and workouts alike, oldest first.
export const GET = apiHandler({
  query: dateRangeQuery,
  handler: async ({ user, query, today }) => {
    const { from, to } = rangeFor(query, today);
    return getActivityLogsForUser(user.id, from, to);
  },
});

// Adds a steps-only walk or a timed workout. `warnings` are rules that don't
// block the save (an unusually fast cadence).
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body }) => {
    const { today, timeZone, latest } = healthClock(request);
    const values = activityLogSchema(latest, today).parse(body);
    const when = resolveLoggedAt({ logDate: values.logDate, time: values.time, today, timeZone });
    if (!when.ok) throw new HealthValidationError("invalid", when.message, { time: when.message });
    const saved = await addActivityCore(user.id, values, when.loggedAt);
    return { ...saved, warnings: activityWarnings(values) };
  },
});
