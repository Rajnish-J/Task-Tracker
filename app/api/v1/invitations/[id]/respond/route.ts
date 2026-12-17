import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { respondToInvitationCore } from "@/lib/db/team-mutations";

export const dynamic = "force-dynamic";

const body = z.object({ accept: z.boolean() });

export const POST = apiHandler({
  body,
  handler: async ({ user, body, params }) => respondToInvitationCore({ invitationId: params.id, accept: body.accept }, user),
});
