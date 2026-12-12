// Dev seed for the global food catalog (spec 1, HT-DB-07).
// Upserts ~24 common foods by (nameNormalized, brand) on the global-catalog
// unique index, so re-running is safe and never truncates or duplicates.
// Values are per 100 g (or 100 ml for baseUnit "ml"), approximated from
// IFCT 2017 / USDA FoodData Central for typical home recipes. They are dev
// fixtures only; real catalog data arrives through the importer (spec 4).
//
// Run with:  npm run db:seed:health   (tsx --env-file=.env scripts/seed-health-foods.ts)
// Requires the schema first:  npm run db:health
import { createId } from "@paralleldrive/cuid2";
import { getTableColumns, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { foodItems } from "@/lib/db/schema";
import type { FoodBaseUnit, FoodCategory } from "@/lib/health/constants";
import { buildFoodSearchText, normalizeFoodName } from "@/lib/health/food-text";

type Nutrients = {
  calories: number;
  proteinG: number;
  carbsG: number;
  sugarG: number;
  fatG: number;
  saturatedFatG: number;
  transFatG?: number;
  fiberG: number;
  sodiumMg: number;
  potassiumMg: number;
  calciumMg: number;
  ironMg: number;
  magnesiumMg?: number;
  zincMg?: number;
  vitaminAMcg?: number;
  vitaminCMg?: number;
  vitaminDMcg?: number;
  vitaminB12Mcg?: number;
  folateMcg?: number;
};

type SeedFood = {
  name: string;
  aliases?: string[];
  category: FoodCategory;
  cuisine?: string;
  baseUnit?: FoodBaseUnit;
  servingLabel: string | null;
  servingSizeG: number | null;
  per100: Nutrients;
};

const SOURCE_REF = "Approx. IFCT 2017 / USDA FoodData Central (dev fixture)";

const FOODS: SeedFood[] = [
  {
    name: "Roti",
    aliases: ["chapati", "phulka", "whole wheat roti"],
    category: "grain",
    servingLabel: "1 roti",
    servingSizeG: 40,
    per100: { calories: 297, proteinG: 9.8, carbsG: 46.4, sugarG: 1.9, fatG: 7.5, saturatedFatG: 1.3, fiberG: 4.9, sodiumMg: 300, potassiumMg: 200, calciumMg: 30, ironMg: 2.7, magnesiumMg: 70, zincMg: 1.5, folateMcg: 30 },
  },
  {
    name: "Steamed rice",
    aliases: ["white rice", "chawal", "plain rice"],
    category: "grain",
    servingLabel: "1 cup",
    servingSizeG: 158,
    per100: { calories: 130, proteinG: 2.7, carbsG: 28.2, sugarG: 0.1, fatG: 0.3, saturatedFatG: 0.1, fiberG: 0.4, sodiumMg: 1, potassiumMg: 35, calciumMg: 10, ironMg: 0.2, magnesiumMg: 12, zincMg: 0.5, folateMcg: 3 },
  },
  {
    name: "Toor dal",
    aliases: ["arhar dal", "dal tadka", "yellow dal"],
    category: "dal_legume",
    servingLabel: "1 katori",
    servingSizeG: 150,
    per100: { calories: 120, proteinG: 6.8, carbsG: 17.8, sugarG: 1.5, fatG: 2.5, saturatedFatG: 0.5, fiberG: 4, sodiumMg: 250, potassiumMg: 300, calciumMg: 30, ironMg: 1.5, magnesiumMg: 40, zincMg: 0.9, folateMcg: 60 },
  },
  {
    name: "Idli",
    aliases: ["rice idli"],
    category: "grain",
    servingLabel: "1 idli",
    servingSizeG: 40,
    per100: { calories: 132, proteinG: 4.4, carbsG: 27, sugarG: 0.5, fatG: 0.4, saturatedFatG: 0.1, fiberG: 1.5, sodiumMg: 290, potassiumMg: 60, calciumMg: 15, ironMg: 0.8 },
  },
  {
    name: "Plain dosa",
    aliases: ["sada dosa", "dosai"],
    category: "grain",
    servingLabel: "1 dosa",
    servingSizeG: 90,
    per100: { calories: 168, proteinG: 3.9, carbsG: 29, sugarG: 0.6, fatG: 3.7, saturatedFatG: 0.6, fiberG: 1, sodiumMg: 260, potassiumMg: 80, calciumMg: 15, ironMg: 0.9 },
  },
  {
    name: "Poha",
    aliases: ["kanda poha", "flattened rice"],
    category: "grain",
    servingLabel: "1 plate",
    servingSizeG: 150,
    per100: { calories: 158, proteinG: 2.8, carbsG: 27, sugarG: 1.5, fatG: 4.6, saturatedFatG: 0.6, fiberG: 1.6, sodiumMg: 300, potassiumMg: 110, calciumMg: 12, ironMg: 2.7, vitaminCMg: 3 },
  },
  {
    name: "Upma",
    aliases: ["rava upma", "sooji upma"],
    category: "grain",
    servingLabel: "1 plate",
    servingSizeG: 180,
    per100: { calories: 150, proteinG: 3.5, carbsG: 22, sugarG: 1, fatG: 5.2, saturatedFatG: 1.2, fiberG: 1.6, sodiumMg: 310, potassiumMg: 90, calciumMg: 15, ironMg: 1 },
  },
  {
    name: "Aloo paratha",
    aliases: ["potato paratha"],
    category: "grain",
    servingLabel: "1 paratha",
    servingSizeG: 120,
    per100: { calories: 265, proteinG: 5.5, carbsG: 36, sugarG: 1.5, fatG: 11, saturatedFatG: 3.5, fiberG: 3.5, sodiumMg: 380, potassiumMg: 240, calciumMg: 25, ironMg: 1.6, vitaminCMg: 4 },
  },
  {
    name: "Paneer",
    aliases: ["cottage cheese"],
    category: "dairy",
    servingLabel: "1 piece",
    servingSizeG: 20,
    per100: { calories: 265, proteinG: 18.3, carbsG: 1.2, sugarG: 1.2, fatG: 20.8, saturatedFatG: 13, fiberG: 0, sodiumMg: 18, potassiumMg: 100, calciumMg: 480, ironMg: 0.2, vitaminAMcg: 200, vitaminB12Mcg: 0.6 },
  },
  {
    name: "Curd",
    aliases: ["dahi", "yogurt", "plain yogurt"],
    category: "dairy",
    servingLabel: "1 katori",
    servingSizeG: 100,
    per100: { calories: 61, proteinG: 3.5, carbsG: 4.7, sugarG: 4.7, fatG: 3.3, saturatedFatG: 2.1, fiberG: 0, sodiumMg: 46, potassiumMg: 155, calciumMg: 121, ironMg: 0.1, magnesiumMg: 12, zincMg: 0.6, vitaminAMcg: 27, vitaminB12Mcg: 0.37 },
  },
  {
    name: "Toned milk",
    aliases: ["milk", "doodh"],
    category: "dairy",
    baseUnit: "ml",
    servingLabel: "1 glass",
    servingSizeG: 200,
    per100: { calories: 58, proteinG: 3.1, carbsG: 4.7, sugarG: 4.7, fatG: 3, saturatedFatG: 1.9, fiberG: 0, sodiumMg: 44, potassiumMg: 140, calciumMg: 120, ironMg: 0, magnesiumMg: 11, vitaminAMcg: 30, vitaminDMcg: 0.1, vitaminB12Mcg: 0.4 },
  },
  {
    name: "Masala chai",
    aliases: ["chai", "tea with milk", "milk tea"],
    category: "beverage",
    baseUnit: "ml",
    servingLabel: "1 cup",
    servingSizeG: 150,
    per100: { calories: 47, proteinG: 1.5, carbsG: 7, sugarG: 6.5, fatG: 1.5, saturatedFatG: 1, fiberG: 0, sodiumMg: 20, potassiumMg: 70, calciumMg: 50, ironMg: 0.1 },
  },
  {
    name: "Sweet lassi",
    aliases: ["lassi"],
    category: "beverage",
    baseUnit: "ml",
    servingLabel: "1 glass",
    servingSizeG: 250,
    per100: { calories: 85, proteinG: 2.8, carbsG: 13, sugarG: 12.5, fatG: 2.5, saturatedFatG: 1.6, fiberG: 0, sodiumMg: 40, potassiumMg: 130, calciumMg: 100, ironMg: 0.1, vitaminB12Mcg: 0.2 },
  },
  {
    name: "Boiled egg",
    aliases: ["egg", "anda", "hard boiled egg"],
    category: "egg",
    servingLabel: "1 egg",
    servingSizeG: 50,
    per100: { calories: 155, proteinG: 12.6, carbsG: 1.1, sugarG: 1.1, fatG: 10.6, saturatedFatG: 3.3, fiberG: 0, sodiumMg: 124, potassiumMg: 126, calciumMg: 50, ironMg: 1.2, magnesiumMg: 10, zincMg: 1.05, vitaminAMcg: 149, vitaminDMcg: 2.2, vitaminB12Mcg: 1.1, folateMcg: 44 },
  },
  {
    name: "Banana",
    aliases: ["kela"],
    category: "fruit",
    servingLabel: "1 medium",
    servingSizeG: 118,
    per100: { calories: 89, proteinG: 1.1, carbsG: 22.8, sugarG: 12.2, fatG: 0.3, saturatedFatG: 0.1, fiberG: 2.6, sodiumMg: 1, potassiumMg: 358, calciumMg: 5, ironMg: 0.3, magnesiumMg: 27, zincMg: 0.2, vitaminAMcg: 3, vitaminCMg: 8.7, folateMcg: 20 },
  },
  {
    name: "Apple",
    aliases: ["seb"],
    category: "fruit",
    servingLabel: "1 medium",
    servingSizeG: 182,
    per100: { calories: 52, proteinG: 0.3, carbsG: 13.8, sugarG: 10.4, fatG: 0.2, saturatedFatG: 0, fiberG: 2.4, sodiumMg: 1, potassiumMg: 107, calciumMg: 6, ironMg: 0.1, magnesiumMg: 5, vitaminAMcg: 3, vitaminCMg: 4.6, folateMcg: 3 },
  },
  {
    name: "Mixed vegetable sabzi",
    aliases: ["mix veg", "sabji", "vegetable curry"],
    category: "vegetable",
    servingLabel: "1 katori",
    servingSizeG: 150,
    per100: { calories: 92, proteinG: 2.4, carbsG: 9, sugarG: 3, fatG: 5.2, saturatedFatG: 0.7, fiberG: 3, sodiumMg: 300, potassiumMg: 260, calciumMg: 35, ironMg: 0.9, vitaminAMcg: 150, vitaminCMg: 15, folateMcg: 25 },
  },
  {
    name: "Rajma curry",
    aliases: ["rajma", "kidney bean curry", "rajma masala"],
    category: "dal_legume",
    servingLabel: "1 katori",
    servingSizeG: 150,
    per100: { calories: 128, proteinG: 5.6, carbsG: 16, sugarG: 2, fatG: 4.5, saturatedFatG: 0.7, fiberG: 5, sodiumMg: 320, potassiumMg: 360, calciumMg: 45, ironMg: 1.9, magnesiumMg: 40, zincMg: 0.8, folateMcg: 90 },
  },
  {
    name: "Chole",
    aliases: ["chana masala", "chickpea curry", "chole masala"],
    category: "dal_legume",
    servingLabel: "1 katori",
    servingSizeG: 150,
    per100: { calories: 155, proteinG: 6.5, carbsG: 19, sugarG: 3, fatG: 6, saturatedFatG: 0.8, fiberG: 5.5, sodiumMg: 350, potassiumMg: 280, calciumMg: 50, ironMg: 2, magnesiumMg: 35, zincMg: 1.1, folateMcg: 100 },
  },
  {
    name: "Veg biryani",
    aliases: ["vegetable biryani", "veg pulao"],
    category: "grain",
    servingLabel: "1 plate",
    servingSizeG: 250,
    per100: { calories: 165, proteinG: 3.6, carbsG: 25, sugarG: 1.5, fatG: 5.5, saturatedFatG: 1.5, fiberG: 1.8, sodiumMg: 380, potassiumMg: 150, calciumMg: 25, ironMg: 0.9 },
  },
  {
    name: "Chicken curry",
    aliases: ["murgh curry", "chicken gravy"],
    category: "meat",
    servingLabel: "1 katori",
    servingSizeG: 150,
    per100: { calories: 148, proteinG: 14, carbsG: 4, sugarG: 1.5, fatG: 8.5, saturatedFatG: 2.2, fiberG: 0.8, sodiumMg: 420, potassiumMg: 260, calciumMg: 25, ironMg: 1.1, magnesiumMg: 22, zincMg: 1.3, vitaminB12Mcg: 0.3 },
  },
  {
    name: "Samosa",
    aliases: ["aloo samosa", "potato samosa"],
    category: "snack",
    servingLabel: "1 samosa",
    servingSizeG: 60,
    per100: { calories: 262, proteinG: 4.6, carbsG: 30, sugarG: 2, fatG: 14, saturatedFatG: 3.5, transFatG: 0.3, fiberG: 2.5, sodiumMg: 420, potassiumMg: 250, calciumMg: 25, ironMg: 1.4 },
  },
  {
    name: "Gulab jamun",
    aliases: ["gulab jamoon"],
    category: "sweet",
    servingLabel: "1 piece",
    servingSizeG: 40,
    per100: { calories: 310, proteinG: 4.5, carbsG: 48, sugarG: 38, fatG: 11, saturatedFatG: 6, fiberG: 0.3, sodiumMg: 60, potassiumMg: 120, calciumMg: 90, ironMg: 0.6 },
  },
  {
    name: "Margherita pizza",
    aliases: ["cheese pizza", "pizza"],
    category: "fast_food",
    cuisine: "global",
    servingLabel: "1 slice",
    servingSizeG: 107,
    per100: { calories: 266, proteinG: 11.4, carbsG: 33, sugarG: 3.6, fatG: 10, saturatedFatG: 4.5, transFatG: 0.3, fiberG: 2.3, sodiumMg: 598, potassiumMg: 172, calciumMg: 188, ironMg: 2.5, magnesiumMg: 24, zincMg: 1.3, vitaminAMcg: 70, vitaminB12Mcg: 0.4 },
  },
];

// Columns written by the seed, in a fixed order. Every row supplies all of them.
function toRow(food: SeedFood) {
  const n = food.per100;
  return {
    id: createId(),
    name: food.name,
    nameNormalized: normalizeFoodName(food.name),
    brand: null as string | null,
    category: food.category,
    cuisine: food.cuisine ?? "indian",
    baseUnit: food.baseUnit ?? "g",
    servingLabel: food.servingLabel,
    servingSizeG: food.servingSizeG,
    calories: n.calories,
    proteinG: n.proteinG,
    carbsG: n.carbsG,
    sugarG: n.sugarG,
    fatG: n.fatG,
    saturatedFatG: n.saturatedFatG,
    transFatG: n.transFatG ?? 0,
    fiberG: n.fiberG,
    sodiumMg: n.sodiumMg,
    potassiumMg: n.potassiumMg,
    calciumMg: n.calciumMg,
    ironMg: n.ironMg,
    magnesiumMg: n.magnesiumMg ?? 0,
    zincMg: n.zincMg ?? 0,
    vitaminAMcg: n.vitaminAMcg ?? 0,
    vitaminCMg: n.vitaminCMg ?? 0,
    vitaminDMcg: n.vitaminDMcg ?? 0,
    vitaminB12Mcg: n.vitaminB12Mcg ?? 0,
    folateMcg: n.folateMcg ?? 0,
    source: "dev-seed",
    sourceRef: SOURCE_REF,
    isVerified: false,
    ownerUserId: null as string | null,
    searchText: buildFoodSearchText(food.name, null, food.aliases),
  };
}

type SeedRow = ReturnType<typeof toRow>;
type SeedKey = keyof SeedRow;

// Never overwritten on conflict: identity and ownership stay as first inserted.
const KEEP_ON_CONFLICT = new Set<SeedKey>(["id", "nameNormalized", "brand", "ownerUserId"]);

async function main() {
  const rows = FOODS.map(toRow);
  const tableColumns = getTableColumns(foodItems);
  const keys = Object.keys(rows[0]) as SeedKey[];
  const ident = (key: SeedKey) => sql.identifier(tableColumns[key].name);

  // drizzle's onConflictDoUpdate target only accepts plain columns, and the
  // global dedupe index is on (nameNormalized, coalesce(brand, '')) WHERE
  // ownerUserId IS NULL, so the upsert is written as one raw statement.
  const result = await db.execute<{ name: string; inserted: boolean }>(sql`
    insert into ${foodItems} (${sql.join(keys.map(ident), sql`, `)})
    values ${sql.join(
      rows.map((row) => sql`(${sql.join(keys.map((key) => sql`${row[key]}`), sql`, `)})`),
      sql`, `,
    )}
    on conflict ("nameNormalized", coalesce("brand", '')) where "ownerUserId" is null
    do update set ${sql.join(
      [
        ...keys
          .filter((key) => !KEEP_ON_CONFLICT.has(key))
          .map((key) => sql`${ident(key)} = excluded.${ident(key)}`),
        sql`"updatedAt" = now()`,
      ],
      sql`, `,
    )}
    returning "name", (xmax = 0) as "inserted"
  `);

  const inserted = result.rows.filter((row) => row.inserted).length;
  console.log(
    `Seeded ${result.rows.length} global foods: ${inserted} inserted, ${result.rows.length - inserted} updated.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
