import { describe, expect, it } from "vitest";

import { DASHBOARD_CARD_ORDER } from "@/lib/health/dashboard-cards";
import {
  HEALTH_ADD_KINDS,
  HEALTH_ADD_OPTIONS,
  HEALTH_METRICS,
  healthMetricHref,
  isAddKind,
  isHealthAddHidden,
  parseAddParam,
} from "@/lib/health/metrics";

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

describe("add registry", () => {
  it("gives every metric page a direct add with its own label", () => {
    for (const config of Object.values(HEALTH_METRICS)) {
      expect(isAddKind(config.add.kind)).toBe(true);
      expect(config.add.label).toMatch(/^Add /);
    }
    expect(HEALTH_METRICS.carbs.add).toEqual({ kind: "food", label: "Add food" });
    expect(HEALTH_METRICS.micros.add.kind).toBe("food");
    expect(HEALTH_METRICS.steps.add).toEqual({ kind: "activity", preset: "steps", label: "Add steps" });
    expect(HEALTH_METRICS.activity.add).toEqual({ kind: "activity", preset: "workout", label: "Add workout" });
    expect(HEALTH_METRICS.weight.add.kind).toBe("weight");
  });

  it("has one chooser option per kind", () => {
    expect(Object.keys(HEALTH_ADD_OPTIONS)).toEqual([...HEALTH_ADD_KINDS]);
  });

  it("parses ?add= and ignores unknown values", () => {
    expect(parseAddParam("food")).toEqual({ kind: "food" });
    expect(parseAddParam("weight")).toEqual({ kind: "weight" });
    expect(parseAddParam(["water", "food"])).toEqual({ kind: "water" });
    expect(parseAddParam("bogus")).toBeNull();
    expect(parseAddParam("FOOD")).toBeNull();
    expect(parseAddParam("")).toBeNull();
    expect(parseAddParam(null)).toBeNull();
    expect(parseAddParam(undefined)).toBeNull();
  });

  it("keeps the spec 7/8 steps and workout links working", () => {
    expect(parseAddParam("steps")).toEqual({ kind: "activity", preset: "steps" });
    expect(parseAddParam("workout")).toEqual({ kind: "activity", preset: "workout" });
  });

  it("hides the add button on onboarding and settings only", () => {
    expect(isHealthAddHidden("/health/onboarding")).toBe(true);
    expect(isHealthAddHidden("/health/settings")).toBe(true);
    expect(isHealthAddHidden("/health/settings/foods")).toBe(true);
    expect(isHealthAddHidden("/health")).toBe(false);
    expect(isHealthAddHidden("/health/water")).toBe(false);
  });
});
