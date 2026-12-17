import { arcPath, areaPath, barIndexAt, fraction, linePath, nearestIndex, niceMax, sliceSpans, summarize } from "~/lib/ui/chart-math";

describe("chart math", () => {
  it("rounds axes up tidily", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(73)).toBe(100);
    expect(niceMax(1800)).toBe(2000);
    expect(niceMax(2200)).toBe(2500);
  });
  it("builds paths spanning the box", () => {
    expect(linePath([0, 10], 100, 50, 10)).toBe("M0.0,50.0 L100.0,0.0");
    expect(areaPath([0, 10], 100, 50, 10)).toContain("Z");
    expect(areaPath([], 100, 50, 10)).toBe("");
  });
  it("maps touches to indexes", () => {
    expect(nearestIndex(0, 5, 100)).toBe(0);
    expect(nearestIndex(100, 5, 100)).toBe(4);
    expect(nearestIndex(999, 5, 100)).toBe(4);
    expect(barIndexAt(99, 4, 100)).toBe(3);
    expect(barIndexAt(-5, 4, 100)).toBe(0);
  });
  it("splits slices proportionally and arcs never close fully", () => {
    expect(sliceSpans([1, 1, 2])).toEqual([[0, 0.25], [0.25, 0.5], [0.5, 1]]);
    expect(sliceSpans([0, 0])).toEqual([[0, 0], [0, 0]]);
    expect(arcPath(50, 50, 40, 0, 1)).toContain("A40,40 0 1 1");
  });
  it("clamps progress", () => {
    expect(fraction(150, 100)).toBe(1);
    expect(fraction(5, 0)).toBe(0);
    expect(fraction(25, 100)).toBe(0.25);
  });
  it("summarizes for screen readers", () => {
    const s = summarize("Weight", [{ label: "Mon", value: 70 }, { label: "Tue", value: 72 }]);
    expect(s).toContain("Highest 72 on Tue");
    expect(s).toContain("lowest 70 on Mon");
    expect(summarize("Weight", [])).toBe("Weight: no data.");
  });
});
