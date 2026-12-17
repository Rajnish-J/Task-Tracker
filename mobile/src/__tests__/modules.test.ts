jest.mock("~/theme/icons", () => ({ HeartPulse: () => null, LayoutDashboard: () => null, Wallet: () => null }));

import { MODULES, moduleFromPath } from "~/lib/modules";

describe("module shell", () => {
  it("lists the three modules in the web's order", () => {
    expect(MODULES.map((m) => m.key)).toEqual(["tasks", "health", "finance"]);
  });

  it("knows the module from any path", () => {
    expect(moduleFromPath("/health/trends")).toBe("health");
    expect(moduleFromPath("/finance")).toBe("finance");
    expect(moduleFromPath("/tasks/timeline")).toBe("tasks");
    expect(moduleFromPath("/settings")).toBe("tasks");
  });
});
