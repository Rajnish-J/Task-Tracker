import { apiHandler } from "@/lib/api/handler";
import { storedTargets } from "@/lib/health/calculations";
import { getHealthProfileForUser } from "@/lib/health/data";
import { recalculationPreview } from "@/lib/health/view-data";
import { HealthValidationError } from "@/lib/health/errors";

export const dynamic = "force-dynamic";

// The stored targets and what "Recalculate" would produce now (null when the
// profile can't be calculated yet). Nothing is saved.
export const GET = apiHandler({
  handler: async ({ user, today }) => {
    const profile = await getHealthProfileForUser(user.id);
    if (!profile) throw new HealthValidationError("not_found", "Set up your health profile first.");
    return { current: storedTargets(profile), preview: recalculationPreview(profile, today) };
  },
});
