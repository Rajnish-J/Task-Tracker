"use server";

import { getCurrentUserId } from "@/lib/auth-session";
import { preferencesPatchSchema } from "@/lib/preferences";
import { mergePreferences } from "@/lib/preferences-store";

export type UpdatePreferencesResult = { ok: true } | { ok: false; message: string };

// Saves part of the signed-in user's preferences (HT-FIX-05). The patch is
// validated, then merged into the stored JSON (lib/preferences-store.ts).
export async function updatePreferences(input: unknown): Promise<UpdatePreferencesResult> {
  const userId = await getCurrentUserId();
  const parsed = preferencesPatchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "That setting isn't valid." };
  await mergePreferences(userId, parsed.data);
  return { ok: true };
}
