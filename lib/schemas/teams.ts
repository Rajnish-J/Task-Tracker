import { z } from "zod";

// Pure team input schemas (no database or next/* imports); re-exported by
// lib/db/team-mutations.ts.

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
  inviteeIds: z.array(z.string().min(1)).max(50).optional(),
});

export const updateTeamSchema = z.object({
  teamId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
});
