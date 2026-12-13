import { describe, expect, it } from "vitest";

import { buildDashboardData, type DashboardProfile, type DashboardRows } from "@/lib/health/dashboard";
import { DASHBOARD_CARD_ORDER, dashboardCards, type DashboardCardKey } from "@/lib/health/dashboard-cards";
import { addDaysIso } from "@/lib/health/dates";
import { zeroNutrients } from "@/lib/health/nutrients";
import { resolveHealthRange } from "@/lib/health/range";

const TODAY = "2026-03-30";

const profile: NonNullable<DashboardProfile> = {
  sex: "male",
  dateOfBirth: "1990-01-01",
  targetWeightKg: 75,
  calorieTarget: 2000,
  proteinTargetG: 120,
  carbTargetG: 250,
  fatTargetG: 70,
  fiberTargetG: 30,
  sugarLimitG: 50,
  waterTargetMl: 2500,
  stepTarget: 10000,
};

const empty: DashboardRows = { food: [], water: [], activity: [], weighIns: [], weightBefore: null };

function cardsFor(rows: DashboardRows, range: "1d" | "7d" = "1d", who: DashboardProfile = profile) {
  const cards = dashboardCards(buildDashboardData(rows, resolveHealthRange(range, TODAY), who));
  return Object.fromEntries(cards.map((card) => [card.key, card])) as Record<DashboardCardKey, (typeof cards)[number]>;
}

describe("dashboardCards", () => {
  it("returns all 11 cards in grid order, with no data", () => {
    const cards = dashboardCards(buildDashboardData(empty, resolveHealthRange("1d", TODAY), profile));
    expect(cards.map((card) => card.key)).toEqual([...DASHBOARD_CARD_ORDER]);
    expect(cards).toHaveLength(11);
    for (const card of cards) {
      expect(card.value).not.toMatch(/NaN|undefined/);
      expect(card.detail).not.toMatch(/NaN|undefined/);
    }
  });

  it("shows today's total against the target, with the real percentage past 100", () => {
    const cards = cardsFor({ ...empty, food: [{ ...zeroNutrients(), date: TODAY, calories: 2400, sugarG: 46, proteinG: 130 }] });
    expect(cards.calories).toMatchObject({ value: "2,400", caption: "today", tone: "bad", detail: "of 2,000 kcal target · 400 kcal over" });
    expect(cards.calories.progress).toMatchObject({ ratio: 1.2, pct: 120 });
    // 46 of 50 g is within 10% of the limit.
    expect(cards.sugar).toMatchObject({ tone: "warn", detail: "of 50 g limit · 4 g left" });
    // Protein past its target is simply reached.
    expect(cards.protein).toMatchObject({ tone: "good", detail: "of 120 g target · reached" });
    expect(cards.fiber.tone).toBe("neutral");
  });

  it("uses the daily average for multi-day ranges and the total as the extra line", () => {
    const food = [0, 1, 2, 3, 4, 5, 6].map((offset) => ({ ...zeroNutrients(), date: addDaysIso(TODAY, -offset), calories: 1400 }));
    const cards = cardsFor({ ...empty, food }, "7d");
    expect(cards.calories).toMatchObject({ value: "1,400", caption: "avg / day", extra: "9,800 kcal in 7 days", tone: "good" });
    expect(cards.calories.delta).toEqual({ text: "New vs the previous 7 days", direction: "up" });
  });

  it("shows carbs and fat as a share of calories", () => {
    const cards = cardsFor({ ...empty, food: [{ ...zeroNutrients(), date: TODAY, calories: 2000, carbsG: 250, fatG: 50 }] });
    expect(cards.carbs.extra).toBe("50% of calories");
    expect(cards.fat.extra).toBe("23% of calories");
  });

  it("asks for a target instead of showing NaN", () => {
    const cards = cardsFor(empty, "1d", { ...profile, calorieTarget: null, targetWeightKg: null });
    expect(cards.calories).toMatchObject({ progress: null, detail: "Set a target" });
    expect(cards.calories.ariaLabel).toContain("no target set");
    expect(cards.weight).toMatchObject({ caption: "No weigh-in yet", detail: "Set a target", value: "—" });
  });

  it("shows the latest weight and colours the change towards the target", () => {
    const weighIns = [{ date: addDaysIso(TODAY, -2), weightKg: 80.4 }];
    const before = { date: addDaysIso(TODAY, -40), weightKg: 82 };
    const towards = cardsFor({ ...empty, weighIns, weightBefore: before }, "7d");
    expect(towards.weight).toMatchObject({ value: "80.4", tone: "good", detail: "Target 75 kg · 5.4 kg to go" });
    expect(towards.weight.extra).toMatch(/1\.6 kg since the range start/);

    const away = cardsFor({ ...empty, weighIns, weightBefore: { ...before, weightKg: 79 } }, "7d");
    expect(away.weight.tone).toBe("bad");
  });

  it("counts workouts in the range and rates the week's minutes", () => {
    const cards = cardsFor({
      ...empty,
      activity: [
        { date: TODAY, steps: 4000, activeMinutes: 45, burned: 300, workouts: 1 },
        { date: addDaysIso(TODAY, -3), steps: 0, activeMinutes: 60, burned: 400, workouts: 1 },
      ],
    });
    expect(cards.activity).toMatchObject({
      value: "1",
      unit: "workout",
      detail: "105 of 150 min this week",
      extra: "45 min active · 300 kcal burned (est.)",
    });
    expect(cards.activity.progress?.pct).toBe(70);
    expect(cards.steps).toMatchObject({ value: "4,000", detail: "of 10,000 target · 6,000 left" });
  });

  it("reports flat and falling deltas", () => {
    const yesterday = addDaysIso(TODAY, -1);
    const water = (date: string, waterMl: number) => ({ date, waterMl });
    expect(cardsFor({ ...empty, water: [water(TODAY, 1000), water(yesterday, 1000)] }).water.delta).toEqual({
      text: "Same as yesterday",
      direction: "flat",
    });
    expect(cardsFor({ ...empty, water: [water(TODAY, 500), water(yesterday, 1000)] }).water.delta).toEqual({
      text: "-50% vs yesterday",
      direction: "down",
    });
  });
});
