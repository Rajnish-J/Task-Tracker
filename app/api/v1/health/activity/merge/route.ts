import { apiHandler } from "@/lib/api/handler";
import { healthBody, healthClock } from "@/lib/api/health";
import { HealthValidationError } from "@/lib/health/errors";
import { mergeStepEntriesCore, toDeletedActivity } from "@/lib/health/mutations";
import { createActivityUndoToken, undoSecret } from "@/lib/health/undo-token";
import { mergeStepsSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Body: { logDate, ids }. Merges a day's steps-only entries into one; the undo
// token removes the merged row and restores the originals.
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body }) => {
    const parsed = mergeStepsSchema.safeParse(body);
    if (!parsed.success) throw new HealthValidationError("invalid", "There's nothing to merge: it takes two or more step entries.");
    const merged = await mergeStepEntriesCore(user.id, parsed.data, healthClock(request).latest);
    return {
      id: merged.id,
      steps: merged.steps,
      count: merged.merged.length,
      undoToken: createActivityUndoToken({ userId: user.id, restore: merged.merged.map(toDeletedActivity), remove: merged.id }, undoSecret()),
    };
  },
});
