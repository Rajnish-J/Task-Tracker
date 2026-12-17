import { apiHandler } from "@/lib/api/handler";
import { removeMemberCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

// Owner removes a member.
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await removeMemberCore({ teamId: params.id, memberUserId: params.userId }, user);
    return {};
  },
});
