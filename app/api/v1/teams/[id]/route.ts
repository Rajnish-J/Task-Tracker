import { apiHandler } from "@/lib/api/handler";
import { jsonBody } from "@/lib/api/mutate";
import { deleteTeamCore, updateTeamCore } from "@/lib/db/team-mutations";
import { getTeam } from "@/lib/team-data";

export const dynamic = "force-dynamic";

// Team detail: roster, and (owner only) pending invitations and permissions.
export const GET = apiHandler({
  handler: async ({ user, params }) => getTeam(params.id, user.id),
});

export const PATCH = apiHandler({
  body: jsonBody,
  handler: async ({ user, body, params }) => {
    await updateTeamCore({ ...body, teamId: params.id } as never, user.id);
    return {};
  },
});

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await deleteTeamCore(params.id, user);
    return {};
  },
});
