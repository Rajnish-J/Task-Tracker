import type { SessionsResponse } from "@/lib/api/contracts";
import { apiHandler } from "@/lib/api/handler";
import { listSessionsCore } from "@/lib/sessions/core";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  handler: async ({ request }): Promise<SessionsResponse> => ({ sessions: await listSessionsCore(request.headers) }),
});
