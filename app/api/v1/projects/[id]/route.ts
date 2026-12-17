import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getProjectBoard } from "@/lib/data";

export const dynamic = "force-dynamic";

// The project board: columns with their task cards.
export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query, params }) => getProjectBoard(params.id, await apiSpace(user, query.teamId)),
});
