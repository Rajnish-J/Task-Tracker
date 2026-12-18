import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getDashboardData, getTaggedItems } from "@/lib/data";

export const dynamic = "force-dynamic";

const dashboardQuery = spaceQuery.extend({ tagId: z.string().min(1).optional() });

// Dashboard data, optionally filtered to one tag (with that tag's items).
export const GET = apiHandler({
  query: dashboardQuery,
  handler: async ({ user, query }) => {
    const space = await apiSpace(user, query.teamId);
    const [dashboard, tagged] = await Promise.all([
      getDashboardData(query.tagId, space),
      query.tagId ? getTaggedItems(query.tagId, space) : Promise.resolve(null),
    ]);
    return { dashboard, tagged };
  },
});
