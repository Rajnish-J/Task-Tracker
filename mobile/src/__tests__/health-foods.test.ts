import { emptyFood, foodBody, nextPage, validateFood } from "~/lib/health/foods";

const ok = () => ({ ...emptyFood(), name: "Paneer tikka", baseUnit: "g", category: "other", calories: "250", proteinG: "18" });

describe("health foods", () => {
  it("requires a name and calories, with the web's messages", () => {
    const e = validateFood(emptyFood());
    expect(e.name).toBeTruthy();
    expect(e.calories).toBeTruthy();
  });
  it("accepts a food with only the core fields", () => {
    expect(validateFood(ok())).toEqual({});
  });
  it("rejects a serving with a label but no amount", () => {
    expect(Object.keys(validateFood({ ...ok(), servingLabel: "1 piece" })).length).toBeGreaterThan(0);
  });
  it("sends servings as the JSON string the web posts", () => {
    expect(foodBody({ ...ok(), servingLabel: "1 piece", servingAmountG: "60" }).servings).toBe('[{"label":"1 piece","amountG":"60"}]');
    expect(foodBody(ok()).servings).toBe("[]");
  });
  it("pages until the last page", () => {
    expect(nextPage({ page: 1, pageCount: 3 })).toBe(2);
    expect(nextPage({ page: 3, pageCount: 3 })).toBeUndefined();
  });
});
