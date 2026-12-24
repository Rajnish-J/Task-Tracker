import { describe, expect, it } from "vitest";

import type { FoodItem } from "@/lib/db/health-schema";

import { parseFoodImport, type NormalizedFoodRow } from "../food-import";
import { dropReplacedRows, missingNutrientFill, planFoodSync, PREFERRED_ROWS } from "../food-sync";
import { providedNutrientKeys, zeroNutrients, type NutrientKey } from "../nutrients";

const SOURCE = "Indian foods dataset";
const [PINTOLA] = PREFERRED_ROWS;

const IDLI = { id: "idli", name: "Idli (steamed)", category: "grains", diet: "veg", calories: 98, protein: 2.5, carbs: 20, fat: 0.5 };
const LASSI = { id: "sweet-lassi", name: "Sweet Lassi", category: "drinks", diet: "veg", calories: 70, protein: 1.5, carbs: 11, fat: 2 };
const PINTOLA_KEPT = { id: PINTOLA.replaces, name: "Pintola All-Natural Peanut Butter (Creamy)", category: "snacks", calories: 588, protein: 26, carbs: 21, fat: 50 };
const PINTOLA_PREFERRED = { id: PINTOLA.id, name: "Pintola All-Natural Peanut Butter Creamy", category: "snacks", calories: 620, protein: 26, carbs: 18, fat: 49 };

function parse(rows: Record<string, unknown>[]): NormalizedFoodRow[] {
  const parsed = parseFoodImport(JSON.stringify(rows), "json", { defaultSource: SOURCE });
  expect(parsed.errors).toEqual([]);
  return parsed.rows;
}

// The catalog row an import of `row` leaves behind.
function stored(row: NormalizedFoodRow, changes: Partial<FoodItem> = {}): FoodItem {
  const { row: number, ...fields } = row;
  return {
    ...fields,
    id: `food-${number}`,
    ownerUserId: null,
    editedAt: null,
    editedByUserId: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...changes,
  };
}

function counts(plan: ReturnType<typeof planFoodSync>) {
  return Object.fromEntries(Object.entries(plan).map(([key, list]) => [key, list.length]));
}

const NOTHING = { added: 0, same: 0, different: 0, edited: 0, switched: 0 };

describe("planFoodSync", () => {
  const [idli] = parse([IDLI]);

  it("adds a food that isn't in the catalog", () => {
    expect(counts(planFoodSync([idli], []))).toEqual({ ...NOTHING, added: 1 });
  });

  it("skips a food with the same values", () => {
    expect(counts(planFoodSync([idli], [stored(idli)]))).toEqual({ ...NOTHING, same: 1 });
  });

  it("compares numbers at the precision of the column", () => {
    const [row] = parse([{ ...IDLI, protein: 2.7 }]);
    expect(counts(planFoodSync([row], [stored(row, { proteinG: Math.fround(2.7) })]))).toEqual({ ...NOTHING, same: 1 });
  });

  it("reports other values without planning a write", () => {
    const plan = planFoodSync([idli], [stored(idli, { calories: 132 })]);
    expect(counts(plan)).toEqual({ ...NOTHING, different: 1 });
    expect(plan.different[0].differences).toEqual([{ field: "calories", catalog: 132, dataset: 98 }]);
  });

  it("ignores nutrients only the catalog has", () => {
    const food = stored(idli, { sodiumMg: 290, providedNutrients: [...idli.providedNutrients!, "sodiumMg"] });
    expect(counts(planFoodSync([idli], [food]))).toEqual({ ...NOTHING, same: 1 });
  });

  it("leaves a food edited in the app alone, even after a rename", () => {
    const edited = { editedAt: new Date(), proteinG: 3 };
    expect(counts(planFoodSync([idli], [stored(idli, edited)]))).toEqual({ ...NOTHING, edited: 1 });
    const renamed = stored(idli, { ...edited, name: "Amma's idli", nameNormalized: "amma s idli" });
    expect(counts(planFoodSync([idli], [renamed]))).toEqual({ ...NOTHING, edited: 1 });
  });
});

describe("preferred rows", () => {
  // Preferred first, so the importer's "last row wins" would pick the other.
  const dataset = [PINTOLA_PREFERRED, PINTOLA_KEPT];

  it("picks the preferred row and switches a catalog that has the other", () => {
    const rows = parse(dropReplacedRows(dataset));
    expect(rows.map((row) => row.sourceRef)).toEqual([PINTOLA.id]);
    const [kept] = parse([PINTOLA_KEPT]);
    expect(counts(planFoodSync(rows, [stored(kept)]))).toEqual({ ...NOTHING, switched: 1 });
    // The second run finds nothing to do.
    expect(counts(planFoodSync(rows, [stored(rows[0])]))).toEqual({ ...NOTHING, same: 1 });
  });

  it("never switches a food edited in the app", () => {
    const rows = parse(dropReplacedRows(dataset));
    const [kept] = parse([PINTOLA_KEPT]);
    expect(counts(planFoodSync(rows, [stored(kept, { editedAt: new Date() })]))).toEqual({ ...NOTHING, edited: 1 });
  });

  it("keeps the other row when the preferred one is missing", () => {
    expect(dropReplacedRows([PINTOLA_KEPT])).toEqual([PINTOLA_KEPT]);
  });
});

describe("missingNutrientFill", () => {
  const [lassi] = parse([LASSI]);
  const older = { ...zeroNutrients(), calories: 85, proteinG: 2.8, carbsG: 13, sugarG: 12.5, fatG: 2.5, saturatedFatG: 1.6, sodiumMg: 40, calciumMg: 100 };

  it("fills only what is missing, and never an older 0", () => {
    const fill = missingNutrientFill(stored(lassi, { carbsG: 13 }), older);
    expect(fill).toEqual({ sugarG: 12.5, saturatedFatG: 1.6, sodiumMg: 40, calciumMg: 100 });
  });

  it("leaves out a value that contradicts the row", () => {
    // 12.5 g sugar doesn't fit 11 g carbs; the rest is still filled in.
    expect(missingNutrientFill(stored(lassi), older)).toEqual({ saturatedFatG: 1.6, sodiumMg: 40, calciumMg: 100 });
  });

  it("finds nothing on a second run", () => {
    const food = stored(lassi);
    const fill = missingNutrientFill(food, older);
    const providedNutrients = providedNutrientKeys([...food.providedNutrients!, ...(Object.keys(fill) as NutrientKey[])]);
    expect(missingNutrientFill({ ...food, ...fill, providedNutrients }, older)).toEqual({});
  });

  it("treats a row without a nutrient list as complete", () => {
    expect(missingNutrientFill(stored(lassi, { providedNutrients: null }), older)).toEqual({});
  });
});
