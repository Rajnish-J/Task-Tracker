import { hitSlopFor, iconLabel, MIN_TARGET } from "~/lib/ui/a11y";

describe("a11y helpers", () => {
  it("pads small targets up to 48dp", () => {
    expect(hitSlopFor(24, 24)).toEqual({ top: 12, bottom: 12, left: 12, right: 12 });
    expect(hitSlopFor(MIN_TARGET, 60)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
  it("builds icon labels", () => {
    expect(iconLabel("Delete", "meal")).toBe("Delete meal");
    expect(iconLabel("Close")).toBe("Close");
  });
});
