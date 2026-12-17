import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { inviteMemberCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

const body = z.object({ inviteeId: z.string().min(1) });

export const POST = apiHandler({
  body,
  handler: async ({ user, body, params }) => {
    await inviteMemberCore({ teamId: params.id, inviteeId: body.inviteeId }, user);
    return {};
  },
});
