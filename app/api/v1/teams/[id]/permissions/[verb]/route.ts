import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { MutationError } from "@/lib/db/mutations";
import { grantPermissions, revokePermissions } from "@/lib/db/permissions";
import { ACTION_VALUES, ALL_PROJECTS_SCOPE, RESOURCE_VALUES } from "@/lib/db/schema";
import { resolveSpace } from "@/lib/space";

export const dynamic = "force-dynamic";

const body = z.object({
  userIds: z.array(z.string().min(1)).min(1),
  pairs: z.array(z.object({ resource: z.enum(RESOURCE_VALUES), action: z.enum(ACTION_VALUES) })).min(1),
  // Omitted: the team-wide default, applying to every project.
  projectId: z.string().min(1).optional(),
});

// POST /teams/:id/permissions/grant and /revoke, owner only.
export const POST = apiHandler({
  body,
  handler: async ({ user, body, params }) => {
    if (params.verb !== "grant" && params.verb !== "revoke") {
      throw new MutationError("We couldn't find that.");
    }
    const space = await resolveSpace(user.id, params.id);
    if (space.role !== "owner") {
      throw new MutationError("Only the team owner can manage member permissions.", "forbidden");
    }
    const change = params.verb === "grant" ? grantPermissions : revokePermissions;
    await change(params.id, body.userIds, body.pairs, body.projectId ?? ALL_PROJECTS_SCOPE);
    return {};
  },
});
