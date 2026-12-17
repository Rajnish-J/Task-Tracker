import { apiHandler } from "@/lib/api/handler";
import { dateRangeQuery, healthBody, healthClock, rangeFor } from "@/lib/api/health";
import { getWaterLogsForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { resolveLoggedAt } from "@/lib/health/log-time";
import { addWaterCore } from "@/lib/health/mutations";
import { waterLogSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  query: dateRangeQuery,
  handler: async ({ user, query, today }) => {
    const { from, to } = rangeFor(query, today);
    return getWaterLogsForUser(user.id, from, to);
  },
});

// Body: { logDate, amountMl, time? }. A day over the soft cap is still saved,
// with `warning: true`; the hard cap is refused ("limit"). A `time` in the
// future is refused.
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body }) => {
    const { today, timeZone, latest } = healthClock(request);
    const values = waterLogSchema(latest, today).parse(body);
    const when = resolveLoggedAt({ logDate: values.logDate, time: values.time, today, timeZone });
    if (!when.ok) throw new HealthValidationError("invalid", when.message, { time: when.message });
    return addWaterCore(user.id, values, when.loggedAt);
  },
});
