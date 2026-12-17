import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { HealthValidationError } from "@/lib/health/errors";
import { restoreActivityCore } from "@/lib/health/mutations";
import { undoSecret, verifyActivityUndoToken } from "@/lib/health/undo-token";

export const dynamic = "force-dynamic";

// Undoes a delete or a merge.
export const POST = apiHandler({
  body: z.object({ undoToken: z.string().min(1) }),
  handler: async ({ user, body }) => {
    const payload = verifyActivityUndoToken(body.undoToken, user.id, undoSecret());
    if (!payload) throw new HealthValidationError("invalid", "That can no longer be undone.");
    await restoreActivityCore(user.id, payload);
    return {};
  },
});
