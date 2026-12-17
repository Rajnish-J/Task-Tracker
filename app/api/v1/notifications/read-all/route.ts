import { apiHandler } from "@/lib/api/handler";
import { markAllNotificationsReadCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ user }) => {
    await markAllNotificationsReadCore(user.id);
    return {};
  },
});
