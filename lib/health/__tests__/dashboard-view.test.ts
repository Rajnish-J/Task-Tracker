import { describe, expect, it } from "vitest";

import { DEFAULT_HEALTH_DASHBOARD_VIEW, parseHealthDashboardView } from "@/lib/health/dashboard-view";

describe("parseHealthDashboardView", () => {
  it("accepts both views", () => {
    expect(parseHealthDashboardView("dashboard")).toBe("dashboard");
    expect(parseHealthDashboardView("cards")).toBe("cards");
  });

  it("falls back to the default for anything else", () => {
    expect(DEFAULT_HEALTH_DASHBOARD_VIEW).toBe("dashboard");
    expect(parseHealthDashboardView(undefined)).toBe("dashboard");
    expect(parseHealthDashboardView("")).toBe("dashboard");
    expect(parseHealthDashboardView("grid")).toBe("dashboard");
  });
});
