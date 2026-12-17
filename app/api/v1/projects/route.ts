import { apiHandler } from "@/lib/api/handler";
import { mutationRoute } from "@/lib/api/mutate";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getProjects } from "@/lib/data";
import { createProjectCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query }) => ({ projects: await getProjects(await apiSpace(user, query.teamId)) }),
});

export const POST = mutationRoute(({ space, body }) => createProjectCore(body as never, space));
