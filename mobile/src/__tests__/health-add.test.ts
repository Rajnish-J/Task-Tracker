import { defaultUnit, mealCalories, mealPayload, rowCalories, rowFor, rowsFromMeal, unitOptions, waterPayload } from "~/lib/health/add";

const food = (over = {}) => ({
  id: "f1", name: "Rice", brand: null, category: "grains", baseUnit: "g", servingLabel: null, servingSizeG: null,
  calories: 130, proteinG: 2.7, carbsG: 28, sugarG: 0, fatG: 0.3, fiberG: 0.4, isCustom: false, ...over,
}) as never;

describe("health add flows", () => {
  it("logs by base unit unless the food has a piece", () => {
    expect(defaultUnit(food())).toBe("g");
    expect(defaultUnit(food({ servingSizeG: 50, servingLabel: "1 roti" }))).toBe("piece");
    expect(unitOptions(food({ servingSizeG: 50 }))).toEqual(["g", "piece"]);
  });

  it("prefills the quantity last logged", () => {
    expect(rowFor(food({ lastUsed: { quantity: 150, unit: "g" } }))).toMatchObject({ quantity: "150", unit: "g" });
  });

  it("previews calories like the server scales them", () => {
    const row = { ...rowFor(food()), quantity: "200" };
    expect(rowCalories(row)).toBe(260);
    expect(mealCalories([row, { ...row, quantity: "100" }])).toBe(390);
    expect(rowCalories({ ...row, quantity: "" })).toBeNull();
  });

  it("builds the request bodies", () => {
    const row = { ...rowFor(food()), quantity: "120" };
    expect(mealPayload({ logDate: "2026-12-17", time: "", mealType: "lunch", notes: "", rows: [row] })).toEqual({
      logDate: "2026-12-17", time: undefined, mealType: "lunch", notes: "", entries: [{ foodItemId: "f1", quantity: 120, unit: "g" }],
    });
    expect(waterPayload("2026-12-17", "08:30", 250)).toEqual({ logDate: "2026-12-17", time: "08:30", amountMl: 250 });
  });

  it("skips earlier entries whose food left the catalog", () => {
    const meal = { entries: [{ food: food(), quantity: 100, unit: "g" }, { food: null, quantity: 1, unit: "g" }] } as never;
    const r = rowsFromMeal(meal);
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toBe(1);
  });
});
