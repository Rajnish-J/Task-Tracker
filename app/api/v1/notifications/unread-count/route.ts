import { apiHandler } from "@/lib/api/handler";
import { getUnreadNotificationCount } from "@/lib/team-data";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  handler: async ({ user }) => ({ count: await getUnreadNotificationCount(user.id) }),
});
