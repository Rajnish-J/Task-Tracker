import { describe, expect, it } from "vitest";

import { getActiveModule, MODULE_ACCENTS, MODULES, otherModules } from "@/lib/modules";

describe("getActiveModule", () => {
  it.each([
    ["/", "tasks"],
    ["/dashboard", "tasks"],
    ["/teams/x", "tasks"],
    ["/settings", "tasks"],
    ["/health", "health"],
    ["/health/water", "health"],
    ["/finance", "finance"],
    ["/finance/months/2026-11", "finance"],
  ] as const)("%s → %s", (pathname, expected) => {
    expect(getActiveModule(pathname)).toBe(expected);
  });

  it("matches on a segment boundary, not a string prefix", () => {
    expect(getActiveModule("/financer")).toBe("tasks");
    expect(getActiveModule("/healthy")).toBe("tasks");
    expect(getActiveModule("/teams/x/finance")).toBe("tasks");
  });

  it("treats a missing pathname as the task tracker", () => {
    expect(getActiveModule(null)).toBe("tasks");
    expect(getActiveModule(undefined)).toBe("tasks");
    expect(getActiveModule("")).toBe("tasks");
  });
});

describe("otherModules", () => {
  it("lists every module except the active one, in MODULES order", () => {
    expect(otherModules("tasks").map((m) => m.key)).toEqual(["health", "finance"]);
    expect(otherModules("health").map((m) => m.key)).toEqual(["tasks", "finance"]);
    expect(otherModules("finance").map((m) => m.key)).toEqual(["tasks", "health"]);
  });

  it("links are absolute", () => {
    for (const module of MODULES) expect(module.href.startsWith("/")).toBe(true);
  });
});

describe("MODULE_ACCENTS", () => {
  it("has an accent for every module", () => {
    for (const module of MODULES) expect(MODULE_ACCENTS[module.key]).toBeDefined();
  });
});
