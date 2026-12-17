import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { mutationRoute } from "@/lib/api/mutate";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getTags } from "@/lib/data";
import { MutationError, resolveTagId } from "@/lib/db/mutations";
import { TAG_COLOR_OPTIONS } from "@/lib/constants";

export const dynamic = "force-dynamic";

const createTagBody = z.object({ name: z.string().trim().min(2).max(40), color: z.enum(TAG_COLOR_OPTIONS).optional() });

export const GET = apiHandler({
  query: spaceQuery,
  handler: async ({ user, query }) => ({ tags: await getTags(await apiSpace(user, query.teamId)) }),
});

// Find-or-create by name, as the web tag picker does.
export const POST = mutationRoute(async ({ space, body }) => {
  const values = createTagBody.parse(body);
  const tagId = await resolveTagId({ tagName: values.name, tagColor: values.color }, space);
  if (!tagId) throw new MutationError("Could not create tag", "invalid");
  const tag = (await getTags(space)).find((row) => row.id === tagId);
  return tag!;
});
