// Verifies the health schema on a live database (spec 1, HT-DB-06/07):
// constraints, upserts, ON DELETE behaviour, relational queries and index use.
// Works inside a temporary user (health-verify-<id>@example.invalid) whose rows
// all cascade away; the user is deleted in `finally` even when a check fails.
// Never writes global catalog rows.
//
// Run with:  npm run db:health:verify   (after db:health and db:seed:health)
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  activityLogs,
  bodyMetrics,
  foodEntries,
  foodImportBatches,
  foodItems,
  healthProfiles,
  mealLogs,
  user,
  waterLogs,
} from "@/lib/db/schema";
import { buildFoodSearchText, normalizeFoodName } from "@/lib/health/food-text";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
}

// 23514 = check_violation, 23505 = unique_violation.
async function expectReject(label: string, code: "23514" | "23505", run: () => Promise<unknown>) {
  try {
    await run();
    report(false, label, "was accepted");
  } catch (err) {
    const actual = pgCode(err);
    report(actual === code, label, actual === code ? `rejected (${code})` : `unexpected error ${actual}: ${String(err)}`);
  }
}

async function countFor(userId: string) {
  const counts = await Promise.all([
    db.$count(healthProfiles, eq(healthProfiles.userId, userId)),
    db.$count(foodItems, eq(foodItems.ownerUserId, userId)),
    db.$count(foodImportBatches, eq(foodImportBatches.userId, userId)),
    db.$count(mealLogs, eq(mealLogs.userId, userId)),
    db.$count(foodEntries, eq(foodEntries.userId, userId)),
    db.$count(waterLogs, eq(waterLogs.userId, userId)),
    db.$count(activityLogs, eq(activityLogs.userId, userId)),
    db.$count(bodyMetrics, eq(bodyMetrics.userId, userId)),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
}

function customFood(userId: string, name: string, calories = 297) {
  return {
    name,
    nameNormalized: normalizeFoodName(name),
    category: "grain",
    servingLabel: "1 roti",
    servingSizeG: 40,
    calories,
    proteinG: 9.8,
    carbsG: 46.4,
    ownerUserId: userId,
    searchText: buildFoodSearchText(name),
  };
}

async function run(userId: string) {
  const today = new Date().toISOString().slice(0, 10);

  // --- HealthProfile -------------------------------------------------------
  await db.insert(healthProfiles).values({ userId, heightCm: 172, currentWeightKg: 70 });
  await db
    .insert(healthProfiles)
    .values({ userId, heightCm: 180 })
    .onConflictDoNothing({ target: healthProfiles.userId });
  const profile = await db.query.healthProfiles.findFirst({
    where: eq(healthProfiles.userId, userId),
    with: { user: true },
  });
  report(
    (await db.$count(healthProfiles, eq(healthProfiles.userId, userId))) === 1 && profile?.heightCm === 172,
    "duplicate profile insert is a no-op (ON CONFLICT DO NOTHING)",
  );
  report(profile?.user.id === userId && profile.waterTargetMl === 3000, "db.query.healthProfiles with user + defaults");
  await expectReject("height 10 cm rejected", "23514", () =>
    db.update(healthProfiles).set({ heightCm: 10 }).where(eq(healthProfiles.userId, userId)),
  );
  await expectReject("unknown goal rejected", "23514", () =>
    db.update(healthProfiles).set({ goal: "bulk" }).where(eq(healthProfiles.userId, userId)),
  );

  // --- FoodItem ------------------------------------------------------------
  const globalRoti = await db.query.foodItems.findFirst({
    where: and(eq(foodItems.nameNormalized, "roti"), isNull(foodItems.ownerUserId), isNull(foodItems.brand)),
  });
  const [custom] = await db.insert(foodItems).values(customFood(userId, "Roti")).returning();
  report(Boolean(custom), "custom food may share a name with a global food");
  if (globalRoti) {
    await expectReject("duplicate global food rejected", "23505", () =>
      db.insert(foodItems).values({ ...customFood(userId, "Roti"), ownerUserId: null }),
    );
  } else {
    console.log("SKIP duplicate global food check (run npm run db:seed:health first)");
  }
  await expectReject("negative nutrient rejected", "23514", () =>
    db.insert(foodItems).values(customFood(userId, "Bad food", -1)),
  );

  // --- MealLog / FoodEntry -------------------------------------------------
  const [meal] = await db.insert(mealLogs).values({ userId, logDate: today, mealType: "lunch" }).returning();
  const entry = {
    userId,
    mealLogId: meal.id,
    foodItemId: custom.id,
    foodName: custom.name,
    quantity: 2,
    unit: "piece",
    quantityInBase: 80,
    calories: 237.6,
    proteinG: 7.84,
    carbsG: 37.12,
  };
  await db.insert(foodEntries).values([entry, entry]);
  report(
    (await db.$count(foodEntries, eq(foodEntries.mealLogId, meal.id))) === 2,
    "same food twice in one meal is allowed",
  );
  await expectReject("quantity 0 rejected", "23514", () =>
    db.insert(foodEntries).values({ ...entry, quantity: 0 }),
  );
  await expectReject("unknown meal type rejected", "23514", () =>
    db.insert(mealLogs).values({ userId, logDate: today, mealType: "brunch" }),
  );
  const mealWithEntries = await db.query.mealLogs.findFirst({
    where: eq(mealLogs.id, meal.id),
    with: { entries: { with: { foodItem: true } } },
  });
  report(
    mealWithEntries?.entries.length === 2 && mealWithEntries.entries[0].foodItem?.id === custom.id,
    "db.query.mealLogs with entries + foodItem",
  );

  await db.delete(foodItems).where(eq(foodItems.id, custom.id));
  const orphaned = await db.query.foodEntries.findMany({ where: eq(foodEntries.mealLogId, meal.id) });
  report(
    orphaned.length === 2 && orphaned.every((e) => e.foodItemId === null && e.foodName === "Roti" && e.calories > 0),
    "deleting a catalog food keeps entries (foodItemId -> NULL, snapshot intact)",
  );

  const [meal2] = await db.insert(mealLogs).values({ userId, logDate: today, mealType: "dinner" }).returning();
  await db.insert(foodEntries).values({ ...entry, foodItemId: null, mealLogId: meal2.id });
  await db.delete(mealLogs).where(eq(mealLogs.id, meal2.id));
  report(
    (await db.$count(foodEntries, eq(foodEntries.mealLogId, meal2.id))) === 0,
    "deleting a meal log cascades to its entries",
  );

  // --- Water / activity / body --------------------------------------------
  await db.insert(waterLogs).values(Array.from({ length: 15 }, () => ({ userId, logDate: today, amountMl: 250 })));
  report((await db.$count(waterLogs, eq(waterLogs.userId, userId))) === 15, "15 × 250 ml quick-adds are 15 rows");
  await expectReject("water amount 0 rejected", "23514", () =>
    db.insert(waterLogs).values({ userId, logDate: today, amountMl: 0 }),
  );

  await db.insert(activityLogs).values({ userId, logDate: today, type: "walking", steps: 9000 });
  const steps = await db.query.activityLogs.findFirst({ where: eq(activityLogs.userId, userId) });
  report(
    steps?.steps === 9000 && steps.durationMin === null && steps.caloriesBurnedManual === false,
    "steps-only activity row",
  );
  await expectReject("negative steps rejected", "23514", () =>
    db.insert(activityLogs).values({ userId, logDate: today, type: "walking", steps: -5 }),
  );
  await expectReject("0-minute workout rejected", "23514", () =>
    db.insert(activityLogs).values({ userId, logDate: today, type: "gym", durationMin: 0 }),
  );
  await expectReject("activity with neither steps nor duration rejected", "23514", () =>
    db.insert(activityLogs).values({ userId, logDate: today, type: "walking", distanceKm: 2 }),
  );

  for (const weightKg of [70.4, 70.1]) {
    await db
      .insert(bodyMetrics)
      .values({ userId, logDate: today, weightKg })
      .onConflictDoUpdate({ target: [bodyMetrics.userId, bodyMetrics.logDate], set: { weightKg } });
  }
  const weighIns = await db.query.bodyMetrics.findMany({ where: eq(bodyMetrics.userId, userId) });
  report(weighIns.length === 1 && Math.abs(weighIns[0].weightKg - 70.1) < 1e-6, "second same-day weigh-in upserts");
  await expectReject("weight 10 kg rejected", "23514", () =>
    db.insert(bodyMetrics).values({ userId, logDate: "2000-01-01", weightKg: 10 }),
  );

  await db.insert(foodImportBatches).values({ userId, fileName: "verify.csv", format: "csv", status: "completed" });
  const withUser = await db.query.user.findFirst({
    where: eq(user.id, userId),
    with: {
      healthProfile: true,
      mealLogs: true,
      waterLogs: true,
      activityLogs: true,
      bodyMetrics: true,
      foodImportBatches: true,
    },
  });
  report(
    Boolean(withUser?.healthProfile) &&
      withUser?.waterLogs.length === 15 &&
      withUser.mealLogs.length === 1 &&
      withUser.activityLogs.length === 1 &&
      withUser.bodyMetrics.length === 1 &&
      withUser.foodImportBatches.length === 1,
    "db.query.user with every health relation",
  );

  // --- Index use for a 30-day read -----------------------------------------
  // Tables are tiny, so the planner would pick a seq scan; disabling it shows
  // the (userId, logDate) index is usable for the range filter.
  await db.transaction(async (tx) => {
    await tx.execute(sql`set local enable_seqscan = off`);
    for (const table of ["MealLog", "WaterLog", "ActivityLog", "BodyMetric"]) {
      const plan = await tx.execute<{ "QUERY PLAN": string }>(sql`
        explain select * from ${sql.identifier(table)}
        where "userId" = ${userId} and "logDate" between (current_date - 29) and current_date
      `);
      const text = plan.rows.map((row) => row["QUERY PLAN"]).join(" | ");
      const usesIndex = /Index|Bitmap/.test(text) && text.includes(`${table}_userId_logDate`);
      report(usesIndex, `30-day ${table} read uses the userId/logDate index`, text.split(" | ")[0].trim());
    }
  });

  // --- Cascade on user delete ----------------------------------------------
  report((await countFor(userId)) > 0, "temporary user has health rows before delete");
  await db.delete(user).where(eq(user.id, userId));
  report((await countFor(userId)) === 0, "deleting the user leaves no orphan health rows");
}

async function main() {
  const userId = `health-verify-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Health verify", email: `${userId}@example.invalid` });
  try {
    await run(userId);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
  }
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  return failures === 0;
}

main()
  .then((ok) => process.exit(ok ? 0 : 1))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
