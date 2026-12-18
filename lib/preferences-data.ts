import { headers } from "next/headers";
import { getScopedSession } from "@/lib/auth-scope";
import { cache } from "react";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { userPreferences } from "@/lib/db/schema";
import { isEmptyStored, resolvePreferences, type Preferences } from "@/lib/preferences";

// The signed-in user's saved preferences (HT-FIX-05), or null when signed out.
// Never redirects: the layouts that call it already guard their own routes.
// `empty` is true when the user has saved nothing yet, so the client can upload
// the choices an older version kept only in this browser.
// One user's saved preferences by id (used by the API, which has no cookie).
export async function getPreferencesForUser(userId: string): Promise<{ preferences: Preferences; empty: boolean }> {
  const [row] = await db
    .select({ data: userPreferences.data })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1);
  return { preferences: resolvePreferences(row?.data), empty: isEmptyStored(row?.data) };
}

export const getUserPreferences = cache(async (): Promise<{ preferences: Preferences; empty: boolean } | null> => {
  const session = await getScopedSession(await headers());
  if (!session) return null;
  return getPreferencesForUser(session.user.id);
});
