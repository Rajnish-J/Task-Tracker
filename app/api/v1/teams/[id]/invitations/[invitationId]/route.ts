import { apiHandler } from "@/lib/api/handler";
import { cancelInvitationCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await cancelInvitationCore(params.invitationId, user.id);
    return {};
  },
});
