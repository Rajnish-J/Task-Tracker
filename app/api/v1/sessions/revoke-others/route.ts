import type { RevokeOthersResponse } from "@/lib/api/contracts";
import { apiHandler } from "@/lib/api/handler";
import { revokeOtherSessionsCore } from "@/lib/sessions/core";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ request }): Promise<RevokeOthersResponse> => ({ revoked: await revokeOtherSessionsCore(request.headers) }),
});
