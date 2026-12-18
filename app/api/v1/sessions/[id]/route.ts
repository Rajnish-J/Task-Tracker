import { apiHandler } from "@/lib/api/handler";
import { revokeSessionCore } from "@/lib/sessions/core";

export const dynamic = "force-dynamic";

export const DELETE = apiHandler({
  handler: async ({ request, params }) => {
    await revokeSessionCore(request.headers, params.id);
    return {};
  },
});
