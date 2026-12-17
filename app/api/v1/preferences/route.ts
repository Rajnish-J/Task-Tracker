import { apiHandler } from "@/lib/api/handler";
import { preferencesPatchSchema } from "@/lib/preferences";
import { getPreferencesForUser } from "@/lib/preferences-data";
import { mergePreferences } from "@/lib/preferences-store";

export const dynamic = "force-dynamic";

// The same stored preferences the web reads, so a change on either shows on both.
export const GET = apiHandler({
  handler: async ({ user }) => (await getPreferencesForUser(user.id)).preferences,
});

// Body: a partial preferences object; merged key by key (see mergePreferences).
export const PATCH = apiHandler({
  body: preferencesPatchSchema,
  handler: async ({ user, body }) => {
    await mergePreferences(user.id, body);
    return (await getPreferencesForUser(user.id)).preferences;
  },
});
