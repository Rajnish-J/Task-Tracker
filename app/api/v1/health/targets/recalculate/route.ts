import { apiHandler } from "@/lib/api/handler";
import { pickTargets } from "@/lib/health/calculations";
import { applyRecalculatedTargetsCore } from "@/lib/health/mutations";

export const dynamic = "force-dynamic";

// Replaces every target with freshly calculated values. The app calls this only
// after the user confirms the preview from GET /health/targets.
export const POST = apiHandler({
  handler: async ({ user, today }) => pickTargets(await applyRecalculatedTargetsCore(user.id, today)),
});
