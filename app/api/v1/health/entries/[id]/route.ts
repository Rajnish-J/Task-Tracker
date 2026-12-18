import { apiHandler } from "@/lib/api/handler";
import { healthBody } from "@/lib/api/health";
import { HealthValidationError } from "@/lib/health/errors";
import { deleteFoodEntryCore, updateFoodEntryCore } from "@/lib/health/mutations";
import { createUndoToken, undoSecret } from "@/lib/health/undo-token";
import { cuidSchema, updateFoodEntrySchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

function entryId(raw: string | undefined): string {
  const parsed = cuidSchema().safeParse(raw);
  if (!parsed.success) throw new HealthValidationError("not_found", "That entry no longer exists.");
  return parsed.data;
}

// Body: { quantity, unit, mealType }. A different mealType moves the entry.
export const PATCH = apiHandler({
  body: healthBody,
  handler: async ({ user, body, params }) =>
    updateFoodEntryCore(user.id, updateFoodEntrySchema.parse({ ...body, entryId: entryId(params.id) })),
});

// Deletes the entry (and its meal if it was the last). `undoToken` restores it
// through POST /health/entries/restore for a couple of minutes.
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    const deleted = await deleteFoodEntryCore(user.id, entryId(params.id));
    return {
      foodName: deleted.entry.foodName,
      mealDeleted: deleted.mealDeleted,
      undoToken: createUndoToken({ userId: user.id, entry: deleted.entry, meal: deleted.meal }, undoSecret()),
    };
  },
});
