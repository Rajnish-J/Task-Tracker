import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getSectionBoard } from "@/lib/data";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query, params }) => getSectionBoard(params.id, await apiSpace(user, query.teamId)),
});
