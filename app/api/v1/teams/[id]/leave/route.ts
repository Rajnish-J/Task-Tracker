import { apiHandler } from "@/lib/api/handler";
import { leaveTeamCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ user, params }) => {
    await leaveTeamCore(params.id, user.id);
    return {};
  },
});
