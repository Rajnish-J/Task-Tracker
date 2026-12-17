import { apiHandler } from "@/lib/api/handler";
import { healthBody } from "@/lib/api/health";
import { HealthValidationError } from "@/lib/health/errors";
import { deleteWaterCore, updateWaterCore } from "@/lib/health/mutations";
import { createWaterUndoToken, undoSecret } from "@/lib/health/undo-token";
import { cuidSchema, updateWaterSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

function waterId(raw: string | undefined): string {
  const parsed = cuidSchema().safeParse(raw);
  if (!parsed.success) throw new HealthValidationError("not_found", "That entry no longer exists.");
  return parsed.data;
}

// Body: { amountMl }.
export const PATCH = apiHandler({
  body: healthBody,
  handler: async ({ user, body, params }) => updateWaterCore(user.id, updateWaterSchema.parse({ ...body, id: waterId(params.id) })),
});

// `undoToken` puts the drink back (same id, date, amount and time) through
// POST /health/water/restore for a couple of minutes.
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    const deleted = await deleteWaterCore(user.id, waterId(params.id));
    const water = {
      id: deleted.id,
      logDate: deleted.logDate,
      amountMl: deleted.amountMl,
      loggedAt: deleted.loggedAt.toISOString(),
      createdAt: deleted.createdAt.toISOString(),
    };
    return {
      amountMl: deleted.amountMl,
      logDate: deleted.logDate,
      undoToken: createWaterUndoToken({ userId: user.id, water }, undoSecret()),
    };
  },
});
