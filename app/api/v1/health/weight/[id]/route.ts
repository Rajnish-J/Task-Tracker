import { apiHandler } from "@/lib/api/handler";
import { HealthValidationError } from "@/lib/health/errors";
import { deleteBodyMetricCore } from "@/lib/health/mutations";
import { cuidSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    const id = cuidSchema().safeParse(params.id);
    if (!id.success) throw new HealthValidationError("not_found", "That weigh-in no longer exists.");
    await deleteBodyMetricCore(user.id, id.data);
    return {};
  },
});
