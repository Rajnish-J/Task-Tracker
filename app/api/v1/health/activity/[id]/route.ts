import { apiHandler } from "@/lib/api/handler";
import { activityWarnings, healthBody, healthClock } from "@/lib/api/health";
import { describeActivity } from "@/lib/health/activity";
import { HealthValidationError } from "@/lib/health/errors";
import { resolveLoggedAt } from "@/lib/health/log-time";
import { deleteActivityCore, toDeletedActivity, updateActivityCore } from "@/lib/health/mutations";
import { createActivityUndoToken, undoSecret } from "@/lib/health/undo-token";
import { activityLogSchema, cuidSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

function activityId(raw: string | undefined): string {
  const parsed = cuidSchema().safeParse(raw);
  if (!parsed.success) throw new HealthValidationError("not_found", "That entry no longer exists.");
  return parsed.data;
}

// The full entry, as when adding. Without `time` the entry keeps its time.
export const PUT = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body, params }) => {
    const { today, timeZone, latest } = healthClock(request);
    const values = activityLogSchema(latest, today).parse({ ...body, id: activityId(params.id) });
    const when = resolveLoggedAt({ logDate: values.logDate, time: values.time, today, timeZone });
    if (!when.ok) throw new HealthValidationError("invalid", when.message, { time: when.message });
    const saved = await updateActivityCore(user.id, values, values.time ? when.loggedAt : undefined);
    return { ...saved, warnings: activityWarnings(values) };
  },
});

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    const deleted = await deleteActivityCore(user.id, activityId(params.id));
    const row = toDeletedActivity(deleted);
    return {
      label: describeActivity(row),
      logDate: row.logDate,
      undoToken: createActivityUndoToken({ userId: user.id, restore: [row], remove: null }, undoSecret()),
    };
  },
});
