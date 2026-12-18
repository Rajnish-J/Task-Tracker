import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { searchUsers } from "@/lib/team-data";

export const dynamic = "force-dynamic";

const query = z.object({
  q: z.string().trim().min(1).max(100),
  // Leave out people already in, or invited to, this team.
  teamId: z.string().min(1).optional(),
});

// Find people to invite. Up to 8 matches by name or email.
export const GET = apiHandler({
  query,
  handler: async ({ user, query }) => ({ users: await searchUsers(user.id, query.q, query.teamId) }),
});
