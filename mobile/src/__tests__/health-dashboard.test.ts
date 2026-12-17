import { anchorLabel, canGoForward, dashboardQuery, dayPoints, stepAnchor } from "~/lib/health/dashboard";

const today = "2026-12-17";

describe("health dashboard helpers", () => {
  it("steps the anchor back and never past today", () => {
    expect(stepAnchor(today, today, 7, -1)).toBe("2026-12-10");
    expect(stepAnchor("2026-12-15", today, 7, 1)).toBe(today);
  });
  it("leaves today out of the query", () => {
    expect(dashboardQuery("7d", today, today)).toEqual({ range: "7d", date: undefined });
    expect(dashboardQuery("7d", "2026-12-10", today)).toEqual({ range: "7d", date: "2026-12-10" });
  });
  it("labels today and past anchors; forward only from the past", () => {
    expect(anchorLabel(today, today)).toBe("Today");
    expect(anchorLabel("2026-12-10", today)).not.toBe("Today");
    expect(canGoForward(today, today)).toBe(false);
    expect(canGoForward("2026-12-10", today)).toBe(true);
  });
  it("turns days into chart points", () => {
    expect(dayPoints([{ date: "2026-12-16", calories: 1800 }, { date: "2026-12-17" }], "calories")).toEqual([
      { label: "12-16", value: 1800 }, { label: "12-17", value: 0 },
    ]);
  });
});
