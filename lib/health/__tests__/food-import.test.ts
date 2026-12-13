import { describe, expect, it } from "vitest";

import {
  detectFoodImportFormat,
  mapCategory,
  normalizeHeader,
  parseFoodImport,
  parseNumberValue,
  parseServingSize,
  parseSourceUnitHints,
} from "../food-import";
import { normalizeFoodName } from "../food-text";

// The sample from spec 4 §2.
const SPEC_SAMPLE = `name,brand,category,cuisine,base_unit,serving_label,serving_size,calories,protein,carbs,sugar,fat,saturated_fat,trans_fat,fiber,sodium,potassium,calcium,iron,magnesium,zinc,vitamin_a,vitamin_c,vitamin_d,vitamin_b12,folate,source,source_ref
Roti (whole wheat),,grain,indian,g,1 roti,40,297,9.5,46.4,2.1,7.5,3.7,0,9.7,2,300,38,2.9,114,0.8,0,0,0,0,14,IFCT 2017,page 42
Masala chai,,beverage,indian,ml,1 cup,150,52,1.4,6.3,6.0,1.8,1.1,0,0,12,48,20,0.2,5,0.1,20,0.2,0.2,0.1,1,home recipe,user note
`;

describe("parseFoodImport: spec sample", () => {
  const result = parseFoodImport(SPEC_SAMPLE, "csv");

  it("parses with zero errors", () => {
    expect(result.errors).toEqual([]);
    expect(result.summary).toMatchObject({ totalRows: 2, validRows: 2, errorRows: 0, duplicateRows: 0 });
    expect(result.summary.unknownColumns).toEqual([]);
  });

  it("maps every column", () => {
    const [roti, chai] = result.rows;
    expect(roti).toMatchObject({
      row: 2,
      name: "Roti (whole wheat)",
      nameNormalized: "roti whole wheat",
      brand: null,
      category: "grain",
      cuisine: "indian",
      baseUnit: "g",
      servingLabel: "1 roti",
      servingSizeG: 40,
      calories: 297,
      proteinG: 9.5,
      carbsG: 46.4,
      fiberG: 9.7,
      magnesiumMg: 114,
      folateMcg: 14,
      source: "IFCT 2017",
      sourceRef: "page 42",
      isVerified: false,
    });
    expect(chai).toMatchObject({ baseUnit: "ml", servingSizeG: 150, vitaminAMcg: 20, vitaminCMg: 0.2 });
  });

  it("builds searchText from name, brand, aliases and cuisine", () => {
    expect(result.rows[0].searchText).toBe("roti whole wheat indian");
  });
});

describe("parseFoodImport: CSV robustness", () => {
  it("handles quoted commas, CRLF, a BOM and blank lines", () => {
    const input = '﻿name,calories,aliases\r\n\r\n"Dal, tadka",120,"arhar dal|yellow dal"\r\n\r\nIdli,132,\r\n';
    const result = parseFoodImport(input, "csv");
    expect(result.errors).toEqual([]);
    expect(result.rows.map((row) => row.name)).toEqual(["Dal, tadka", "Idli"]);
    expect(result.rows[0].aliases).toEqual(["arhar dal", "yellow dal"]);
    expect(result.rows[0].searchText).toBe("dal tadka arhar dal yellow dal indian");
  });

  it("rejects a row with more values than columns", () => {
    const result = parseFoodImport("name,calories\nRoti, whole wheat,297\n", "csv");
    expect(result.errors[0]).toMatchObject({ row: 2 });
    expect(result.errors[0].message).toMatch(/3 values/);
  });

  it("reports an unterminated quote as a file error", () => {
    const result = parseFoodImport('name,calories\n"Roti,297\n', "csv");
    expect(result.errors[0]).toMatchObject({ row: 0 });
  });
});

describe("parseFoodImport: synonyms and units", () => {
  it("accepts synonym headers and unit suffixes", () => {
    const input = [
      "Food Name,Energy (kcal),Protein (g),Carbohydrates,Total Sugar,Total Fat,Sat Fat,Dietary Fibre,Sodium (mg),Vitamin A (µg),Iron_mg,Unit,Piece Weight",
      "Boiled egg,155,12.6,1.1,1.1,10.6,3.3,0,124,149,1.2,g,50",
    ].join("\n");
    const result = parseFoodImport(input, "csv");
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({
      name: "Boiled egg",
      calories: 155,
      proteinG: 12.6,
      carbsG: 1.1,
      sugarG: 1.1,
      fatG: 10.6,
      saturatedFatG: 3.3,
      sodiumMg: 124,
      vitaminAMcg: 149,
      ironMg: 1.2,
      servingSizeG: 50,
    });
    expect(result.summary.unitlessColumns).toEqual([]);
  });

  it("converts units from header suffixes and value suffixes", () => {
    const input = "name,calories,sodium_g,vitamin_c_mcg,calcium\nSalted thing,100,1.2,500,0.25 g\n";
    const result = parseFoodImport(input, "csv");
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({ sodiumMg: 1200, vitaminCMg: 0.5, calciumMg: 250 });
  });

  it("uses source unit hints for unitless micronutrient columns", () => {
    const input = "name,calories,vitamin_a,iron\nCarrot,41,0.835,0.3\n";
    const withoutHints = parseFoodImport(input, "csv");
    expect(withoutHints.summary.unitlessColumns).toEqual(["ironMg", "vitaminAMcg"]);
    expect(withoutHints.rows[0].vitaminAMcg).toBe(0.835);

    const withHints = parseFoodImport(input, "csv", { sourceUnitHints: { vitaminAMcg: "mg" } });
    expect(withHints.rows[0].vitaminAMcg).toBe(835);
  });

  it("treats trace as 0 and blanks as 0 for optional nutrients", () => {
    const result = parseFoodImport("name,calories,protein,fat,fiber,sugar\nTea,2,tr,—,NA,<0.1\n", "csv");
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({ proteinG: 0, fatG: 0, fiberG: 0, sugarG: 0 });
  });

  it("infers ml from a litre serving size and coerces kg/l", () => {
    const result = parseFoodImport("name,calories,serving_size\nMilk carton,58,1 l\nRice bag,130,1 kg\n", "csv");
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({ baseUnit: "ml", servingSizeG: 1000 });
    expect(result.rows[1]).toMatchObject({ baseUnit: "g", servingSizeG: 1000 });
  });

  it("maps categories and flags unknown ones", () => {
    const result = parseFoodImport("name,calories,category\nA,1,Pulses\nB,1,Milk & Milk Products\nC,1,Spaceship\n", "csv");
    expect(result.rows.map((row) => row.category)).toEqual(["dal_legume", "dairy", "other"]);
    expect(result.warnings).toEqual([expect.objectContaining({ row: 4, field: "category" })]);
  });
});

describe("parseFoodImport: errors", () => {
  it("rejects rows missing name or calories, with row and field", () => {
    const result = parseFoodImport("name,calories\n,120\nIdli,\n", "csv");
    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([
      expect.objectContaining({ row: 2, field: "name" }),
      expect.objectContaining({ row: 3, field: "calories", message: "Calories are required." }),
    ]);
    expect(result.summary.errorRows).toBe(2);
  });

  it("rejects negative and implausible values", () => {
    const result = parseFoodImport("name,calories,protein,carbs,sugar\nA,-5,1,1,0\nB,950,1,1,0\nC,100,120,1,0\nD,100,1,10,30\n", "csv");
    expect(result.rows).toEqual([]);
    expect(result.errors.map((error) => [error.row, error.field])).toEqual([
      [2, "calories"],
      [3, "calories"],
      [4, "protein"],
      [5, "sugar"],
    ]);
  });

  it("rejects non-numeric values", () => {
    const result = parseFoodImport("name,calories,protein\nA,100,lots\n", "csv");
    expect(result.errors[0]).toMatchObject({ row: 2, field: "protein" });
  });

  it("rejects a kilojoule column with a clear message", () => {
    const result = parseFoodImport("name,energy_kj\nA,500\n", "csv");
    expect(result.rows).toEqual([]);
    expect(result.errors[0].message).toMatch(/kilojoules/);
  });

  it("reports a missing calories column", () => {
    const result = parseFoodImport("name,protein\nA,1\n", "csv");
    expect(result.errors.map((error) => error.field)).toContain("calories");
  });

  it("rejects two columns with the same meaning", () => {
    const result = parseFoodImport("name,kcal,energy_kcal\nA,1,1\n", "csv");
    expect(result.errors[0].message).toMatch(/both mean "calories"/);
  });

  it("allows an all-zero row but warns", () => {
    const result = parseFoodImport("name,calories\nWater,0\n", "csv");
    expect(result.rows).toHaveLength(1);
    expect(result.warnings[0]).toMatchObject({ row: 2 });
    expect(result.summary.warningRows).toBe(1);
  });

  it("enforces the size and row caps", () => {
    const big = parseFoodImport("name,calories\n" + "x".repeat(200), "csv", { maxBytes: 100 });
    expect(big.errors[0].message).toMatch(/limit/);

    const many = parseFoodImport("name,calories\n" + "A,1\n".repeat(6), "csv", { maxRows: 5 });
    expect(many.errors[0].message).toMatch(/6 rows; the limit is 5/);
  });
});

describe("parseFoodImport: duplicates", () => {
  it("keeps the last row for a repeated name + brand", () => {
    const result = parseFoodImport("name,brand,calories\nRoti,,290\nroti!,,300\nRoti,Aashirvaad,310\n", "csv");
    expect(result.rows.map((row) => [row.row, row.calories])).toEqual([
      [3, 300],
      [4, 310],
    ]);
    expect(result.summary.duplicateRows).toBe(1);
    expect(result.warnings[0]).toMatchObject({ row: 2 });
  });
});

describe("parseFoodImport: JSON", () => {
  it("accepts an array", () => {
    const result = parseFoodImport(JSON.stringify([{ food: "Idli", kcal: 132, aliases: ["rice idli"] }]), "json");
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({ row: 1, name: "Idli", calories: 132, aliases: ["rice idli"] });
  });

  it("accepts { foods: [...] } and reports bad items", () => {
    const result = parseFoodImport(JSON.stringify({ foods: [{ name: "Poha", calories: "158" }, 5] }), "json");
    expect(result.rows.map((row) => row.name)).toEqual(["Poha"]);
    expect(result.errors).toEqual([expect.objectContaining({ row: 2 })]);
  });

  it("accepts different synonyms in different objects, with their own units", () => {
    const input = JSON.stringify([
      { food: "Idli", kcal: 132, "Vitamin C (mg)": 1 },
      { name: "Lemon water", energy_kcal: 20, vitamin_c_mcg: 500, unit: "ml" },
    ]);
    const result = parseFoodImport(input, "json");
    expect(result.errors).toEqual([]);
    expect(result.rows.map((row) => [row.name, row.calories, row.vitaminCMg])).toEqual([
      ["Idli", 132, 1],
      ["Lemon water", 20, 0.5],
    ]);
  });

  it("rejects one object giving the same field twice", () => {
    const result = parseFoodImport(JSON.stringify([{ name: "A", kcal: 1, calories: 2 }]), "json");
    expect(result.errors).toEqual([expect.objectContaining({ row: 1, field: "calories" })]);
  });

  it("rejects other shapes and invalid JSON", () => {
    expect(parseFoodImport('{"items": []}', "json").errors[0].message).toMatch(/array/);
    expect(parseFoodImport("[{", "json").errors[0].message).toMatch(/valid JSON/);
  });
});

describe("helpers", () => {
  it("normalizes headers", () => {
    expect(normalizeHeader("Energy (kcal)")).toMatchObject({ kind: "field", field: "calories" });
    expect(normalizeHeader("Vitamin B12 (µg) per 100 g")).toMatchObject({ field: "vitaminB12Mcg", unit: "mcg" });
    expect(normalizeHeader("Energy (kJ)")).toMatchObject({ kind: "kilojoules" });
    expect(normalizeHeader("Comments")).toMatchObject({ kind: "unknown" });
  });

  it("parses numbers", () => {
    expect(parseNumberValue("1,234.5")).toMatchObject({ kind: "number", value: 1234.5 });
    expect(parseNumberValue("tr")).toMatchObject({ kind: "number", value: 0 });
    expect(parseNumberValue("")).toEqual({ kind: "empty" });
    expect(parseNumberValue("12 mg")).toMatchObject({ value: 12, unit: "mg" });
    expect(parseNumberValue("abc")).toMatchObject({ kind: "invalid" });
  });

  it("parses serving sizes", () => {
    expect(parseServingSize("1 kg")).toEqual({ value: 1000, unit: "g" });
    expect(parseServingSize("250 ml")).toEqual({ value: 250, unit: "ml" });
    expect(parseServingSize("40")).toEqual({ value: 40, unit: null });
    expect(parseServingSize("a lot")).toBe("invalid");
  });

  it("maps categories", () => {
    expect(mapCategory("Cereals")).toEqual({ category: "grain", known: true });
    expect(mapCategory("")).toEqual({ category: "other", known: true });
  });

  it("detects the format", () => {
    expect(detectFoodImportFormat("foods.JSON", "")).toBe("json");
    expect(detectFoodImportFormat(null, '  [{"name":"a"}]')).toBe("json");
    expect(detectFoodImportFormat(null, "name,calories")).toBe("csv");
  });

  it("parses CLI unit hints", () => {
    expect(parseSourceUnitHints("vitamin_a=mg, sodium=g")).toEqual({ vitaminAMcg: "mg", sodiumMg: "g" });
    expect(parseSourceUnitHints("warp=mg")).toHaveProperty("error");
    expect(parseSourceUnitHints("iron=kg")).toHaveProperty("error");
  });

  it("keeps Devanagari vowel signs when normalizing names", () => {
    expect(normalizeFoodName("दाल  (तड़का)")).toBe(normalizeFoodName("दाल तड़का"));
    expect(normalizeFoodName("दाल")).toBe("दाल");
    expect(normalizeFoodName("Café Latte!")).toBe("cafe latte");
  });
});
