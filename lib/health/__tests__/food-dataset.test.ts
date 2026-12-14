import { describe, expect, it } from "vitest";

import { inferCategory, parseDiet, parseFoodImport, parseServings } from "../food-import";
import { pieceLabel } from "../food-text";
import { providedNutrientKeys } from "../nutrients";
import { foodItemSchema, parseFoodForm } from "../validation";

// The shape of data/health/indian_foods.json: nested servings, a local name
// next to aliases, a veg/non-veg marker, an external id, and fiber only on
// some rows. No vitamins or minerals.
const DATASET = JSON.stringify([
  {
    id: "idli",
    name: "Idli (steamed)",
    hindiName: "Idli",
    category: "grains",
    diet: "veg",
    calories: 98,
    protein: 2.5,
    carbs: 20,
    fat: 0.5,
    servings: [
      { id: "1pc", label: "1 piece (40 g)", amount: 40 },
      { id: "2pc", label: "2 pieces (80 g)", amount: 80 },
    ],
  },
  {
    id: "egg-dosa",
    name: "Egg Dosa",
    hindiName: "Muttai Dosai",
    aliases: ["egg dosa", "muttai dosai", "dosa with egg"],
    category: "grains",
    diet: "non-veg",
    calories: 175,
    protein: 8.5,
    carbs: 21,
    fat: 6.5,
    fiber: 1.2,
    servings: [{ id: "1dos", label: "1 egg dosa (125 g)", amount: 125 }],
  },
  {
    id: "fish-curry",
    name: "Fish Curry",
    category: "non-veg",
    diet: "non-veg",
    calories: 120,
    protein: 14,
    carbs: 4,
    fat: 5,
    servings: [{ id: "1bowl", label: "1 bowl (150 g)", amount: 150 }],
  },
  {
    id: "chicken-curry",
    name: "Chicken Curry",
    category: "non-veg",
    diet: "non-veg",
    calories: 150,
    protein: 15,
    carbs: 5,
    fat: 8,
    servings: [{ id: "100g", label: "100 g", amount: 100 }],
  },
  {
    id: "avial",
    name: "Avial",
    category: "curry",
    diet: "veg",
    calories: 110,
    protein: 2.5,
    carbs: 9,
    fat: 7,
    fiber: 3,
    servings: [{ id: "1bowl", label: "1 bowl (150 g)", amount: 150 }],
  },
]);

describe("parseFoodImport: Indian foods dataset shape", () => {
  const result = parseFoodImport(DATASET, "json", { defaultSource: "Indian foods dataset" });
  const byName = Object.fromEntries(result.rows.map((row) => [row.name, row]));

  it("imports every row without errors or ignored columns", () => {
    expect(result.errors).toEqual([]);
    expect(result.summary).toMatchObject({ totalRows: 5, validRows: 5, errorRows: 0 });
    expect(result.summary.unknownColumns).toEqual([]);
  });

  it("records only the nutrients each row has", () => {
    expect(byName["Idli (steamed)"].providedNutrients).toEqual(["calories", "proteinG", "carbsG", "fatG"]);
    expect(byName["Egg Dosa"].providedNutrients).toEqual(["calories", "proteinG", "carbsG", "fatG", "fiberG"]);
    // Missing nutrients are still stored as 0, only marked as missing.
    expect(byName["Idli (steamed)"].fiberG).toBe(0);
    expect(byName["Idli (steamed)"].ironMg).toBe(0);
  });

  it("keeps the servings and uses the first as the piece size", () => {
    expect(byName["Idli (steamed)"]).toMatchObject({
      servingLabel: "1 piece",
      servingSizeG: 40,
      servings: [
        { label: "1 piece (40 g)", amountG: 40 },
        { label: "2 pieces (80 g)", amountG: 80 },
      ],
    });
    // A label that is only an amount stays as it is.
    expect(byName["Chicken Curry"].servingLabel).toBe("100 g");
  });

  it("merges the local name into aliases without duplicates", () => {
    expect(byName["Idli (steamed)"].aliases).toEqual(["Idli"]);
    // "egg dosa" is the name itself, and "Muttai Dosai" repeats an alias.
    expect(byName["Egg Dosa"].aliases).toEqual(["muttai dosai", "dosa with egg"]);
    expect(byName["Egg Dosa"].searchText).toContain("muttai dosai");
  });

  it("maps diet, the external id and the source", () => {
    expect(byName["Idli (steamed)"]).toMatchObject({ diet: "veg", sourceRef: "idli", source: "Indian foods dataset" });
    expect(byName["Egg Dosa"].diet).toBe("non_veg");
  });

  it("infers a category for non-veg dishes and curries from the name", () => {
    expect(byName["Idli (steamed)"].category).toBe("grain");
    expect(byName["Fish Curry"].category).toBe("seafood");
    expect(byName["Chicken Curry"].category).toBe("meat");
    expect(byName["Avial"].category).toBe("vegetable");
  });

  it("reports a broken serving as a row error", () => {
    const broken = parseFoodImport(
      JSON.stringify([{ name: "Vada", calories: 300, servings: [{ label: "1 vada" }] }]),
      "json",
    );
    expect(broken.rows).toEqual([]);
    expect(broken.errors).toEqual([{ row: 1, field: "servings", message: 'Serving "1 vada" needs an amount in g or ml.' }]);
  });
});

describe("dataset helpers", () => {
  it("inferCategory", () => {
    expect(inferCategory("Prawn Masala", "non_veg", "non_veg")).toBe("seafood");
    expect(inferCategory("Kerala Meen Curry", "non_veg", "curry")).toBe("seafood");
    expect(inferCategory("Muttai Curry", "non_veg", "curry")).toBe("egg");
    expect(inferCategory("Mutton Sukka", "non_veg", "non_veg")).toBe("meat");
    expect(inferCategory("Mutton Sukka", null, "non_veg")).toBe("meat");
    expect(inferCategory("Paneer Butter Masala", "veg", "curry")).toBe("vegetable");
    // "Eggplant" is not an egg.
    expect(inferCategory("Eggplant Fry", "veg", "curry")).toBe("vegetable");
  });

  it("parseDiet", () => {
    expect(parseDiet("veg")).toBe("veg");
    expect(parseDiet("Non-Veg")).toBe("non_veg");
    expect(parseDiet("non vegetarian")).toBe("non_veg");
    expect(parseDiet("")).toBeNull();
    expect(parseDiet(undefined)).toBeNull();
    expect(parseDiet("vegan-ish")).toBe("invalid");
  });

  it("parseServings", () => {
    expect(parseServings([{ label: "1 cup", amount: "250 ml" }])).toEqual({
      servings: [{ label: "1 cup", amountG: 250 }],
      problems: [],
    });
    expect(parseServings("1 idli=40|2 idlis=80").servings).toEqual([
      { label: "1 idli", amountG: 40 },
      { label: "2 idlis", amountG: 80 },
    ]);
    expect(parseServings(null)).toEqual({ servings: null, problems: [] });
    expect(parseServings([{ amount: 40 }]).problems).toEqual(["Serving 1 has no label."]);
    expect(parseServings(42).problems).toEqual(["Servings must be a list."]);
  });

  it("pieceLabel", () => {
    expect(pieceLabel("1 piece (40 g)")).toBe("1 piece");
    expect(pieceLabel("1 glass (250 ml)")).toBe("1 glass");
    expect(pieceLabel("100 g")).toBe("100 g");
    expect(pieceLabel("(40 g)")).toBe("(40 g)");
  });

  it("providedNutrientKeys treats null as every nutrient", () => {
    expect(providedNutrientKeys(null)).toHaveLength(19);
    expect(providedNutrientKeys(["fatG", "proteinG"])).toEqual(["calories", "proteinG", "fatG"]);
  });
});

describe("foodItemSchema: dataset fields", () => {
  const base = { name: "Idli", baseUnit: "g", calories: 98 };

  it("defaults diet, servings and providedNutrients to null", () => {
    expect(foodItemSchema.parse(base)).toMatchObject({ diet: null, servings: null, providedNutrients: null });
  });

  it("orders providedNutrients, drops duplicates and always counts calories", () => {
    const parsed = foodItemSchema.parse({ ...base, providedNutrients: ["fatG", "proteinG", "fatG"] });
    expect(parsed.providedNutrients).toEqual(["calories", "proteinG", "fatG"]);
  });

  it("rejects an unknown diet, nutrient or serving", () => {
    expect(foodItemSchema.safeParse({ ...base, diet: "vegan" }).success).toBe(false);
    expect(foodItemSchema.safeParse({ ...base, providedNutrients: ["omega3"] }).success).toBe(false);
    expect(foodItemSchema.safeParse({ ...base, servings: [{ label: "1 idli", amountG: 0 }] }).success).toBe(false);
  });
});

describe("parseFoodForm", () => {
  const form = {
    name: "Idli",
    baseUnit: "g",
    category: "grain",
    diet: "veg",
    calories: "110",
    proteinG: "3",
    carbsG: "",
    ironMg: "0.8",
    aliases: "kutti idli, rice cake",
    servings: JSON.stringify([
      { label: "1 idli (45 g)", amountG: "45" },
      { label: "", amountG: "" },
      { label: "3 idlis", amountG: "135" },
    ]),
  };

  it("keeps only filled nutrients as provided and derives the piece size", () => {
    const parsed = parseFoodForm(form);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data).toMatchObject({
      diet: "veg",
      calories: 110,
      carbsG: 0,
      ironMg: 0.8,
      providedNutrients: ["calories", "proteinG", "ironMg"],
      aliases: ["kutti idli", "rice cake"],
      servings: [
        { label: "1 idli (45 g)", amountG: 45 },
        { label: "3 idlis", amountG: 135 },
      ],
      servingLabel: "1 idli",
      servingSizeG: 45,
      source: null,
    });
  });

  it("clears the piece size when every serving is removed", () => {
    const parsed = parseFoodForm({ ...form, servings: "[]" });
    expect(parsed.success && parsed.data).toMatchObject({ servings: null, servingLabel: null, servingSizeG: null });
  });

  it("flags a serving without an amount on the servings field", () => {
    const parsed = parseFoodForm({ ...form, servings: JSON.stringify([{ label: "1 idli", amountG: "" }]) });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues[0].path[0]).toBe("servings");
  });

  it("never takes source or owner from the form", () => {
    const parsed = parseFoodForm({ ...form, source: "admin", sourceRef: "x", ownerUserId: "someone" });
    expect(parsed.success && parsed.data).toMatchObject({ source: null, sourceRef: null });
    expect(parsed.success && "ownerUserId" in parsed.data).toBe(false);
  });
});
