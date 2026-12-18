import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getTaskForSheet } from "@/lib/data";
import { MutationError } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// A task with its story tasks, tag and the project's columns.
export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query, params }) => {
    const detail = await getTaskForSheet(params.id, await apiSpace(user, query.teamId));
    if (!detail) throw new MutationError("We couldn't find that task.");
    return detail;
  },
});
