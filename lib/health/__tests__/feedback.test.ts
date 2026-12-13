import { describe, expect, it } from "vitest";

import { countLabel, HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";

describe("health feedback", () => {
  it("names the water amount", () => {
    expect(HEALTH_FEEDBACK.waterAdded(500)).toBe("Water added (+500 ml)");
    expect(HEALTH_FEEDBACK.waterAdded(1250)).toMatch(/^Water added \(\+1,?250 ml\)$/);
  });

  it("uses the standard titles", () => {
    expect(HEALTH_FEEDBACK.mealLogged).toBe("Meal logged");
    expect(HEALTH_FEEDBACK.activityLogged).toBe("Activity logged");
    expect(HEALTH_FEEDBACK.weighInSaved).toBe("Weigh-in saved");
    expect(HEALTH_FEEDBACK.entryDeleted).toBe("Entry deleted");
  });

  it("says what failed and what to do", () => {
    expect(networkFailure("save the meal")).toBe("Couldn't save the meal. Check your connection and try again.");
  });

  it("pluralises counts", () => {
    expect(countLabel(1, "food")).toBe("1 food");
    expect(countLabel(3, "food")).toBe("3 foods");
    expect(countLabel(2, "entry", "entries")).toBe("2 entries");
  });
});
