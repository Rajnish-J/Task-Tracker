import { apiHandler } from "@/lib/api/handler";
import { mutationRoute } from "@/lib/api/mutate";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getSectionsTree } from "@/lib/data";
import { createSectionCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// The sidebar tree: sections with their projects, plus projects with no section.
export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query }) => getSectionsTree(await apiSpace(user, query.teamId)),
});

export const POST = mutationRoute(({ space, body }) => createSectionCore(body as never, space));
