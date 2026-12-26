import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Saved preferences against a real database (HT-FIX-05). Skipped unless
// TEST_DATABASE_URL points at a scratch database with migration 0012 applied
// (npm run db:preferences). Creates two throwaway users and deletes them.
//
//   TEST_DATABASE_URL=postgres://… npm test

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DATABASE_URL)("saved preferences (database)", () => {
  const suffix = Math.random().toString(36).slice(2, 10);
  const userA = `pref-it-a-${suffix}`;
  const userB = `pref-it-b-${suffix}`;

  let db: typeof import("@/lib/db").db;
  let schema: typeof import("@/lib/db/schema");
  let drizzle: typeof import("drizzle-orm");
  let store: typeof import("@/lib/preferences-store");
  let prefs: typeof import("@/lib/preferences");

  async function saved(userId: string) {
    const [row] = await db.select().from(schema.userPreferences).where(drizzle.eq(schema.userPreferences.userId, userId));
    return row?.data;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    ({ db } = await import("@/lib/db"));
    schema = await import("@/lib/db/schema");
    drizzle = await import("drizzle-orm");
    store = await import("@/lib/preferences-store");
    prefs = await import("@/lib/preferences");
    for (const id of [userA, userB]) {
      await db.insert(schema.user).values({ id, name: id, email: `${id}@example.invalid` });
    }
  });

  afterAll(async () => {
    if (!db) return;
    for (const id of [userA, userB]) await db.delete(schema.user).where(drizzle.eq(schema.user.id, id));
  });

  it("creates the row on the first save and reads it back", async () => {
    await store.mergePreferences(userA, { theme: "dark" });
    expect(prefs.resolvePreferences(await saved(userA)).theme).toBe("dark");
  });

  it("merges later saves key by key, nested objects included", async () => {
    await store.mergePreferences(userA, { font: "poppins", chat: { disabledTools: ["delete_project"] } });
    await store.mergePreferences(userA, { weekStartsOn: 0, chat: { model: "openai/gpt-oss-20b" }, taskDefaults: { priority: "HIGH" } });
    const resolved = prefs.resolvePreferences(await saved(userA));
    expect(resolved).toMatchObject({
      theme: "dark",
      font: "poppins",
      weekStartsOn: 0,
      taskDefaults: { priority: "HIGH", tagId: null },
      chat: { disabledTools: ["delete_project"], model: "openai/gpt-oss-20b" },
    });
  });

  it("never touches another user's row", async () => {
    expect(await saved(userB)).toBeUndefined();
    await store.mergePreferences(userB, { theme: "light" });
    expect(prefs.resolvePreferences(await saved(userA)).theme).toBe("dark");
    expect(prefs.resolvePreferences(await saved(userB)).theme).toBe("light");
  });

  it("clears a default tag the user doesn't own", async () => {
    await store.mergePreferences(userA, { taskDefaults: { tagId: "someone-elses-tag" } });
    expect(prefs.resolvePreferences(await saved(userA)).taskDefaults.tagId).toBeNull();
  });

  it("deletes with the user", async () => {
    await db.delete(schema.user).where(drizzle.eq(schema.user.id, userB));
    expect(await saved(userB)).toBeUndefined();
  });
});
