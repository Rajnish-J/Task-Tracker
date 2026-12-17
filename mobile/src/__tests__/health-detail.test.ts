import { detailEntries, detailMeta, detailSeries, detailSummary, entryPaths } from "~/lib/health/detail";

const food = { id: "e1", foodName: "Rice", logDate: "2026-12-16", mealType: "lunch", quantity: 200, unit: "g", calories: 260 };

describe("health detail model", () => {
  it("knows every detail screen", () => {
    expect(detailMeta("weight")?.unit).toBe("kg");
    expect(detailMeta("nope")).toBeUndefined();
  });
  it("lists food entries newest first with their quantity for editing", () => {
    const rows = detailEntries("calories", { entries: [food, { ...food, id: "e2" }] });
    expect(rows.map((r) => r.id)).toEqual(["e2", "e1"]);
    expect(rows[0]).toMatchObject({ kind: "food", quantity: 200, unit: "g", mealType: "lunch" });
    expect(rows[0].subtitle).toContain("260 kcal");
  });
  it("lists water, workouts and weigh-ins", () => {
    expect(detailEntries("water", { entries: [{ id: "w", logDate: "d", amountMl: 500, loggedAt: null }] })[0]).toMatchObject({ kind: "water", title: "500 ml", quantity: 500 });
    expect(detailEntries("activity", { summary: { entries: [{ id: "a", logDate: "d", type: "gym", steps: null, durationMin: 45, createdAt: "2026-12-16T07:00:00Z" }] } })[0].title).toContain("gym");
    expect(detailEntries("weight", { rows: [{ id: "x", logDate: "d", weightKg: 71, loggedAt: null }] })[0].title).toBe("71 kg");
    expect(detailEntries("micros", {})).toEqual([]);
  });
  it("draws the right series for each metric", () => {
    expect(detailSeries("calories", { series: [{ date: "2026-12-16", value: 1800 }] })).toEqual([{ label: "12-16", value: 1800 }]);
    expect(detailSeries("activity", { summary: { series: [{ date: "2026-12-16", minutes: 30 }] } })).toEqual([{ label: "12-16", value: 30 }]);
    expect(detailSeries("weight", { rows: [{ logDate: "2026-12-16", weightKg: 71 }] })).toEqual([{ label: "12-16", value: 71 }]);
  });
  it("summarises a nutrient against its target", () => {
    const lines = detailSummary("calories", { unit: "kcal", view: { days: 2 }, summary: { totals: { calories: 3000 } }, target: { kind: "target", value: 2000 } });
    expect(lines).toEqual(["Total 3,000 kcal · 1,500 kcal/day", "Target 2,000 kcal/day"]);
  });
  it("routes deletes and restores; weigh-ins have no undo", () => {
    expect(entryPaths("food").restore).toBe("/health/entries/restore");
    expect(entryPaths("weight").restore).toBeNull();
  });
});
