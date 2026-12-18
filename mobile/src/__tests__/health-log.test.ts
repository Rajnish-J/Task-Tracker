import { stepsPayload, weightPayload, workoutPayload } from "~/lib/health/log";

describe("health log payloads", () => {
  it("logs steps as a walk, time left out when blank", () => {
    expect(stepsPayload({ logDate: "2026-12-17", time: "", steps: "8000" })).toEqual({ logDate: "2026-12-17", time: undefined, type: "walking", steps: 8000 });
  });
  it("leaves blank workout fields out", () => {
    const p = workoutPayload({ logDate: "d", time: "07:30", type: "gym", durationMin: "45", distanceKm: "", intensity: "high", caloriesBurned: "", notes: " " });
    expect(p).toMatchObject({ time: "07:30", durationMin: 45, distanceKm: undefined, caloriesBurned: undefined, notes: undefined });
  });
  it("sends a weigh-in with only the measures filled", () => {
    const p = weightPayload({ logDate: "d", time: "", weightKg: "71.5", bodyFatPct: "", waistCm: "82", chestCm: "", hipCm: "", notes: "" });
    expect(p).toMatchObject({ weightKg: 71.5, waistCm: 82, bodyFatPct: undefined });
  });
});
