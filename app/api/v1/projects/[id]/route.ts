import { apiHandler } from "@/lib/api/handler";
import { deleteRoute, mutationRoute } from "@/lib/api/mutate";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getProjectBoard } from "@/lib/data";
import { deleteProjectCore, updateProjectCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// The project board: columns with their task cards.
export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query, params }) => getProjectBoard(params.id, await apiSpace(user, query.teamId)),
});

export const PATCH = mutationRoute(async ({ space, body, params }) => {
  await updateProjectCore({ ...body, projectId: params.id } as never, space);
  return {};
});

export const DELETE = deleteRoute(async ({ space, params }) => {
  await deleteProjectCore(params.id, space);
  return {};
});
