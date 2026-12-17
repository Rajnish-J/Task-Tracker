import { z } from "zod";

import type { MutationSpace } from "@/lib/db/mutations";
import { resolveSpace } from "@/lib/space";

import type { ApiUser } from "./auth";

// Every task endpoint takes an optional `teamId` query value: absent means the
// user's personal space. A team the user isn't in answers "not found".
export const spaceQuery = z.object({ teamId: z.string().min(1).optional() });

export function apiSpace(user: ApiUser, teamId?: string): Promise<MutationSpace> {
  return resolveSpace(user.id, teamId);
}
