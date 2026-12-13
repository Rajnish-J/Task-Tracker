import { describe, expect, it } from "vitest";

import { DASHBOARD_CARD_ORDER } from "@/lib/health/dashboard-cards";
import { HEALTH_METRICS, healthMetricHref } from "@/lib/health/metrics";

describe("healthMetricHref", () => {
  it("links every dashboard card to its own page with the range", () => {
    for (const key of DASHBOARD_CARD_ORDER) {
      expect(healthMetricHref(key, "7d")).toBe(`${HEALTH_METRICS[key].href}?range=7d`);
    }
  });

  it("leaves the default range out of the URL", () => {
    expect(healthMetricHref("calories", "1d")).toBe("/health/calories");
  });

  it("sends micros and workouts to their own pages", () => {
    expect(healthMetricHref("micros", "30d")).toBe("/health/micro-nutrients?range=30d");
    expect(healthMetricHref("activity", "14d")).toBe("/health/activity?range=14d");
    expect(healthMetricHref("steps", "14d")).toBe("/health/steps?range=14d");
  });

  it("covers all 11 cards with distinct pages", () => {
    const hrefs = DASHBOARD_CARD_ORDER.map((key) => healthMetricHref(key, "3d"));
    expect(new Set(hrefs).size).toBe(11);
    for (const href of hrefs) expect(href).not.toContain("add=");
  });
});
