import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getSectionsTree } from "@/lib/data";

export const dynamic = "force-dynamic";

// The sidebar tree: sections with their projects, plus projects with no section.
export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query }) => getSectionsTree(await apiSpace(user, query.teamId)),
});
