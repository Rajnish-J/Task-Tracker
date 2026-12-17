import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { HealthValidationError } from "@/lib/health/errors";
import { restoreWaterCore } from "@/lib/health/mutations";
import { undoSecret, verifyWaterUndoToken } from "@/lib/health/undo-token";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  body: z.object({ undoToken: z.string().min(1) }),
  handler: async ({ user, body }) => {
    const payload = verifyWaterUndoToken(body.undoToken, user.id, undoSecret());
    if (!payload) throw new HealthValidationError("invalid", "That entry can no longer be restored.");
    return restoreWaterCore(user.id, payload.water);
  },
});
