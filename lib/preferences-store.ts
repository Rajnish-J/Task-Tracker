import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { tags, userPreferences } from "@/lib/db/schema";
import type { PreferencesPatch } from "@/lib/preferences";

// Saves a (validated) patch into one user's row (HT-FIX-05). Only that user's
// row is ever touched: the id comes from the session, never from the patch.
//
// The merge happens in the database, key by key, so two devices changing
// different settings never overwrite each other. `taskDefaults`, `chat` and
// `reminders` are objects, so they merge one level deep: a plain `data || patch` would replace
// the whole nested object.
export async function mergePreferences(userId: string, input: PreferencesPatch): Promise<void> {
  const patch: PreferencesPatch = { ...input };
  if (Object.keys(patch).length === 0) return;

  // A default tag must be one of the user's own personal tags; anything else
  // is cleared rather than trusted.
  if (patch.taskDefaults?.tagId) {
    const [owned] = await db
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.id, patch.taskDefaults.tagId), eq(tags.userId, userId), isNull(tags.teamId)))
      .limit(1);
    if (!owned) patch.taskDefaults = { ...patch.taskDefaults, tagId: null };
  }

  const json = JSON.stringify(patch);
  await db
    .insert(userPreferences)
    .values({ userId, data: patch as Record<string, unknown> })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        data: sql`(coalesce(${userPreferences.data}, '{}'::jsonb) || (${json}::jsonb - 'taskDefaults' - 'chat' - 'reminders'))
          || jsonb_build_object(
            'taskDefaults', coalesce(${userPreferences.data}->'taskDefaults', '{}'::jsonb) || coalesce((${json}::jsonb)->'taskDefaults', '{}'::jsonb),
            'chat', coalesce(${userPreferences.data}->'chat', '{}'::jsonb) || coalesce((${json}::jsonb)->'chat', '{}'::jsonb),
            'reminders', coalesce(${userPreferences.data}->'reminders', '{}'::jsonb) || coalesce((${json}::jsonb)->'reminders', '{}'::jsonb)
          )`,
        updatedAt: new Date(),
      },
    });
}
