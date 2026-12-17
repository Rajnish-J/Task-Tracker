import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getTags } from "@/lib/data";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query }) => ({ tags: await getTags(await apiSpace(user, query.teamId)) }),
});
