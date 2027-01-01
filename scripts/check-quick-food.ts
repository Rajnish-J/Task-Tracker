// Checks quick-added foods against a live database, inside two temporary
// users whose rows cascade away; they are deleted in `finally`.
//
// Run with:  npm run db:health:quick-food
import "./use-admin-db";
import { createId } from "@paralleldrive/cuid2";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { foodEntries, foodItems, user } from "@/lib/db/schema";
import { HealthValidationError } from "@/lib/health/errors";
import { searchFoods } from "@/lib/health/food-search";
import { createMealLogCore, saveQuickFoodCore, updateFoodEntryCore, updateMealLogCore } from "@/lib/health/mutations";
import { buildQuickFood } from "@/lib/health/quick-food";
import { mealLogSchema, updateFoodEntrySchema } from "@/lib/health/validation";

let failures = 0;
function report(ok: boolean, label: string) {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}`);
}

async function rejects(promise: Promise<unknown>): Promise<HealthValidationError | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    if (error instanceof HealthValidationError) return error;
    throw error;
  }
}

const DAY = new Date().toISOString().slice(0, 10);

function quick(name: string, calories: string) {
  const built = buildQuickFood({ name, basis: "serving", baseUnit: "g", servingSize: "", calories });
  if (!built.ok) throw new Error(JSON.stringify(built.fieldErrors));
  return built.food;
}

const meal = (entries: unknown[], mealLogId?: string) =>
  mealLogSchema(DAY).parse({ mealLogId, logDate: DAY, mealType: "snack", entries: JSON.stringify(entries) });

const entryOf = async (id: string) => (await db.select().from(foodEntries).where(eq(foodEntries.id, id)))[0];

async function run(userId: string, otherId: string) {
  const name = `Zzquick ${createId().slice(0, 8)}`;
  const samosa = quick(name, "262");
  const vada = quick(`${name} two`, "1400");

  const values = meal([{ rowId: "a", quickFood: samosa, quantity: 2, unit: "piece" }]);
  const saved = await createMealLogCore(userId, values);
  const entryId = saved.quickEntries[0]?.entryId;
  const logged = await entryOf(entryId);
  report(saved.quickEntries[0]?.rowId === "a" && logged.foodItemId === null, "logs a quick food with no catalog row");
  report(Math.abs(logged.calories - 524) < 0.1, "stores calories for the quantity (2 × 262)");
  const owned = await db.select().from(foodItems).where(eq(foodItems.ownerUserId, userId));
  report(owned.length === 0, "doesn't save the food until asked");

  const retry = await createMealLogCore(userId, values);
  report(retry.duplicate && retry.quickEntries[0]?.entryId === entryId, "a retry returns the same meal and entry");
  const second = await createMealLogCore(userId, meal([{ rowId: "b", quickFood: vada, quantity: 2, unit: "piece" }]));
  report(!second.duplicate, "a different quick food isn't taken for a retry");

  await updateFoodEntryCore(
    userId,
    updateFoodEntrySchema.parse({ entryId, quantity: 1, unit: "piece", mealType: "snack" }),
  );
  report(Math.abs((await entryOf(entryId)).calories - 262) < 0.1, "changes the quantity of an unsaved quick food");

  const foreign = await rejects(saveQuickFoodCore(otherId, entryId, samosa));
  report(foreign?.code === "not_found", "refuses another user's entry");

  const food = await saveQuickFoodCore(userId, entryId, samosa);
  report((await entryOf(entryId)).foodItemId === food.id, "saving creates the food and links the entry");
  const found = await searchFoods(userId, name);
  report(found.some((item) => item.id === food.id), "a saved food is found by search");

  const secondEntry = second.quickEntries[0].entryId;
  const clash = await rejects(saveQuickFoodCore(userId, secondEntry, { ...vada, name }));
  report(clash?.code === "conflict" && "name" in clash.fieldErrors, "a name clash is reported on the name");
  report((await entryOf(secondEntry)).foodItemId === null, "a name clash leaves the entry alone");

  const edited = await updateMealLogCore(
    userId,
    meal(
      [
        { entryId: secondEntry, quantity: 2, unit: "piece" },
        { rowId: "c", quickFood: quick(`${name} three`, "90"), quantity: 1, unit: "piece" },
      ],
      second.mealLogId,
    ),
  );
  report(edited.quickEntries.length === 1 && edited.entryCount === 2, "adds a quick food while editing a meal");
}

async function main() {
  const ids = [`health-quick-${createId()}`, `health-quick-other-${createId()}`];
  await db.insert(user).values(ids.map((id) => ({ id, name: "Quick food check", email: `${id}@example.invalid` })));
  try {
    await run(ids[0], ids[1]);
  } finally {
    for (const id of ids) await db.delete(user).where(eq(user.id, id));
  }
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
