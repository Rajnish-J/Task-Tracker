import { apiHandler } from "@/lib/api/handler";
import { markNotificationReadCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ user, params }) => {
    await markNotificationReadCore(params.id, user.id);
    return {};
  },
});
