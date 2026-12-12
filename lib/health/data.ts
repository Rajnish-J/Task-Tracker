import { cache } from "react";
import { eq } from "drizzle-orm";

import { getCurrentUserId } from "@/lib/auth-session";
import { db } from "@/lib/db";
import { healthProfiles, type HealthProfile } from "@/lib/db/schema";

// Read helpers for the health module. Every function derives the user from the
// session (redirecting to /login without one), so data is always owner-scoped.

// The signed-in user's profile, or null before onboarding has created one.
// Wrapped in cache() so the health layout and a page can both call it in the
// same request without a second query.
export const getHealthProfile = cache(async (): Promise<HealthProfile | null> => {
  const userId = await getCurrentUserId();
  const profile = await db.query.healthProfiles.findFirst({
    where: eq(healthProfiles.userId, userId),
  });
  return profile ?? null;
});
