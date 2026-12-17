import { apiHandler } from "@/lib/api/handler";
import { healthBody, healthClock } from "@/lib/api/health";
import { getMealForEditForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { resolveLoggedAt } from "@/lib/health/log-time";
import { deleteMealLogCore, updateMealLogCore } from "@/lib/health/mutations";
import { cuidSchema, mealLogSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

const notFound = () => new HealthValidationError("not_found", "That meal no longer exists.");

function mealId(raw: string | undefined): string {
  const parsed = cuidSchema("That meal no longer exists.").safeParse(raw);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

// The meal in the shape the editor prefills (entries, notes, time).
export const GET = apiHandler({
  handler: async ({ user, params }) => {
    const meal = await getMealForEditForUser(user.id, mealId(params.id));
    if (!meal) throw notFound();
    return meal;
  },
});

// Replaces the meal's entries. Without `time` the meal keeps its time.
export const PUT = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body, params }) => {
    const { today, timeZone, latest } = healthClock(request);
    const values = mealLogSchema(latest).parse({ ...body, mealLogId: mealId(params.id) });
    const when = resolveLoggedAt({ logDate: values.logDate, time: values.time, today, timeZone });
    if (!when.ok) throw new HealthValidationError("invalid", when.message, { time: when.message });
    return updateMealLogCore(user.id, values, values.time ? when.loggedAt : undefined);
  },
});

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await deleteMealLogCore(user.id, mealId(params.id));
    return {};
  },
});
