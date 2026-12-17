import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { healthBody, healthClock } from "@/lib/api/health";
import { getDailyNutritionForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { resolveLoggedAt } from "@/lib/health/log-time";
import { createMealLogCore } from "@/lib/health/mutations";
import { isoDateSchema, mealLogSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// One day's meals with their entries and totals (`date`, default today).
export const GET = apiHandler({
  query: z.object({ date: isoDateSchema.optional() }),
  handler: async ({ user, query, today }) => getDailyNutritionForUser(user.id, query.date ?? today),
});

// Logs a meal: { logDate, time?, mealType, notes?, entries: [{ foodItemId, quantity, unit }] }.
// Nutrients are recomputed on the server from the catalog. `duplicate: true`
// means the same meal was already saved (a retry), and nothing was added.
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body }) => {
    const { today, timeZone, latest } = healthClock(request);
    const values = mealLogSchema(latest).parse(body);
    const when = resolveLoggedAt({ logDate: values.logDate, time: values.time, today, timeZone });
    if (!when.ok) throw new HealthValidationError("invalid", when.message, { time: when.message });
    return createMealLogCore(user.id, values, when.loggedAt);
  },
});
