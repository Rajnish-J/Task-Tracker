import { apiHandler } from "@/lib/api/handler";
import { jsonBody } from "@/lib/api/mutate";
import { createTeamCore } from "@/lib/db/team-mutations";
import { getTeamsOverview, getUserTeams } from "@/lib/team-data";

export const dynamic = "force-dynamic";

// The user's teams, plus whether they may create another.
export const GET = apiHandler({
  handler: async ({ user }) => {
    const [teams, overview] = await Promise.all([getUserTeams(user.id), getTeamsOverview(user)]);
    return { teams, overview };
  },
});

export const POST = apiHandler({
  body: jsonBody,
  handler: async ({ user, body }) => createTeamCore(body as never, user),
});
