import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { todayIso } from "@/lib/health/dates";

// Two-user isolation against a real database (spec 10 HT-VALID-03/05).
// Skipped unless TEST_DATABASE_URL points at a scratch Neon database with the
// health schema applied (npm run db:health). It creates two throwaway users,
// writes as one and attacks as the other, then deletes both. The cascade from
// deleting a user is checked last. Never point it at production.
//
//   TEST_DATABASE_URL=postgres://… npm test

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

// The loaders read the user from the session; here it's whoever `as` names.
const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/health/session", () => ({
  getHealthUserId: async () => session.userId,
  getHealthApiUserId: async () => session.userId || null,
  requireHealthSession: async () => ({ user: { id: session.userId } }),
}));

describe.skipIf(!TEST_DATABASE_URL)("health ownership isolation (database)", () => {
  const suffix = Math.random().toString(36).slice(2, 10);
  const userA = `health-it-a-${suffix}`;
  const userB = `health-it-b-${suffix}`;
  const foodName = `Isolation test food ${suffix}`;
  const today = todayIso();

  // Loaded after DATABASE_URL is swapped, so lib/db connects to the test DB.
  let m: typeof import("@/lib/health/mutations");
  let data: typeof import("@/lib/health/data");
  let v: typeof import("@/lib/health/validation");
  let db: typeof import("@/lib/db").db;
  let schema: typeof import("@/lib/db/schema");
  let drizzle: typeof import("drizzle-orm");
  let searchFoods: typeof import("@/lib/health/food-search").searchFoods;

  const ids = { meal: "", entry: "", water: "", activity: "", weighIn: "", food: "" };

  async function rowsOf(userId: string): Promise<number> {
    const { eq } = drizzle;
    const tables = [
      schema.healthProfiles,
      schema.bodyMetrics,
      schema.mealLogs,
      schema.foodEntries,
      schema.waterLogs,
      schema.activityLogs,
    ] as const;
    let total = 0;
    for (const table of tables) total += await db.$count(table, eq(table.userId, userId));
    total += await db.$count(schema.foodItems, eq(schema.foodItems.ownerUserId, userId));
    return total;
  }

  async function expectNotFound(promise: Promise<unknown>) {
    const { HealthValidationError } = await import("@/lib/health/errors");
    const error = await promise.then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(HealthValidationError);
    expect((error as InstanceType<typeof HealthValidationError>).code).toBe("not_found");
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    ({ db } = await import("@/lib/db"));
    schema = await import("@/lib/db/schema");
    drizzle = await import("drizzle-orm");
    m = await import("@/lib/health/mutations");
    data = await import("@/lib/health/data");
    v = await import("@/lib/health/validation");
    ({ searchFoods } = await import("@/lib/health/food-search"));

    await db.insert(schema.user).values([
      { id: userA, name: "Isolation A", email: `${userA}@example.invalid` },
      { id: userB, name: "Isolation B", email: `${userB}@example.invalid` },
    ]);

    // User A: a profile, a custom food, a meal, a drink, a walk and a weigh-in.
    await m.saveOnboardingCore(
      userA,
      v.saveOnboardingSchema(today).parse({
        dateOfBirth: "1990-01-01",
        sex: "female",
        heightCm: "165",
        currentWeightKg: "60",
        goal: "maintain",
        targetWeightKg: "",
        weeklyRateKg: "0.5",
        activityLevel: "light",
        calorieTarget: "1900",
        proteinTargetG: "90",
        carbTargetG: "230",
        fatTargetG: "60",
        fiberTargetG: "27",
        sugarLimitG: "47",
        waterTargetMl: "2100",
        stepTarget: "8000",
      }),
      today,
    );
    const food = await m.createCustomFoodCore(
      userA,
      v.foodItemSchema.parse({ name: foodName, baseUnit: "g", calories: "120", carbsG: "20", proteinG: "4", fatG: "2" }),
    );
    ids.food = food.id;
    const meal = await m.createMealLogCore(
      userA,
      v.mealLogSchema(today).parse({
        logDate: today,
        mealType: "lunch",
        entries: JSON.stringify([{ foodItemId: food.id, quantity: 150, unit: "g" }]),
      }),
    );
    ids.meal = meal.mealLogId;
    const { eq } = drizzle;
    const [entry] = await db
      .select({ id: schema.foodEntries.id })
      .from(schema.foodEntries)
      .where(eq(schema.foodEntries.mealLogId, meal.mealLogId));
    ids.entry = entry.id;
    ids.water = (await m.addWaterCore(userA, v.waterLogSchema(today).parse({ amountMl: "500" }))).id;
    ids.activity = (
      await m.addActivityCore(userA, v.activityLogSchema(today).parse({ type: "walking", steps: "4000" }))
    ).id;
    ids.weighIn = (await m.saveBodyMetricCore(userA, v.bodyMetricSchema(today).parse({ logDate: today, weightKg: "60" })))
      .metric.id;
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    const { inArray } = drizzle;
    await db.delete(schema.user).where(inArray(schema.user.id, [userA, userB]));
  }, 30_000);

  it("gives user B nothing when reading", async () => {
    session.userId = userB;
    expect(await data.getHealthProfile()).toBeNull();
    expect(await data.getWeightHistory()).toEqual([]);
    expect(await data.getNutritionEntries(today, today)).toEqual([]);
    expect(await data.getMealForEdit(ids.meal)).toBeNull();
    expect(await data.getWaterLogs(today, today)).toEqual([]);
    expect(await data.getActivityLogs(today, today)).toEqual([]);

    session.userId = userA;
    expect(await data.getHealthProfile()).not.toBeNull();
    expect(await data.getWaterLogs(today, today)).toHaveLength(1);
  });

  it("refuses user B's edits and deletes of A's rows as not_found", async () => {
    const before = await rowsOf(userA);
    await expectNotFound(m.deleteMealLogCore(userB, ids.meal));
    await expectNotFound(m.deleteFoodEntryCore(userB, ids.entry));
    await expectNotFound(
      m.updateFoodEntryCore(userB, { entryId: ids.entry, quantity: 999, unit: "g", mealType: "dinner" }),
    );
    await expectNotFound(m.updateWaterCore(userB, { id: ids.water, amountMl: 4000 }));
    await expectNotFound(m.deleteWaterCore(userB, ids.water));
    await expectNotFound(
      m.updateActivityCore(userB, { ...v.activityLogSchema(today).parse({ type: "walking", steps: "1" }), id: ids.activity }),
    );
    await expectNotFound(m.deleteActivityCore(userB, ids.activity));
    await expectNotFound(m.deleteBodyMetricCore(userB, ids.weighIn));
    await expectNotFound(m.mergeStepEntriesCore(userB, { logDate: today, ids: [ids.activity, ids.activity] }, today));
    expect(await rowsOf(userA)).toBe(before);
  });

  it("won't let user B log A's custom food", async () => {
    await expectNotFound(
      m.createMealLogCore(
        userB,
        v.mealLogSchema(today).parse({
          logDate: today,
          mealType: "snack",
          entries: JSON.stringify([{ foodItemId: ids.food, quantity: 100, unit: "g" }]),
        }),
      ),
    );
    expect(await rowsOf(userB)).toBe(0);
  });

  it("keeps A's custom foods out of B's search", async () => {
    expect((await searchFoods(userA, foodName)).map((food) => food.id)).toContain(ids.food);
    expect((await searchFoods(userB, foodName)).map((food) => food.id)).not.toContain(ids.food);
  });

  it("deletes every health row when the user is deleted", async () => {
    const { eq } = drizzle;
    expect(await rowsOf(userA)).toBeGreaterThan(0);
    await db.delete(schema.user).where(eq(schema.user.id, userA));
    expect(await rowsOf(userA)).toBe(0);
  });
});
