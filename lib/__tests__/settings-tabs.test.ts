import { describe, expect, it } from "vitest";

import { parseFinanceSettingsTab } from "@/lib/finance/settings-tabs";
import { HEALTH_SETTINGS_TABS, parseHealthSettingsTab } from "@/lib/health/settings-tabs";

describe("settings tabs", () => {
  it("Health opens on General and lists General, Appearance and Notifications first", () => {
    expect(HEALTH_SETTINGS_TABS.slice(0, 3).map((t) => t.value)).toEqual(["general", "appearance", "notifications"]);
    expect(parseHealthSettingsTab(undefined)).toBe("general");
  });

  it("Health keeps old and tracker tabs working, and falls back to General", () => {
    expect(parseHealthSettingsTab("account")).toBe("general");
    expect(parseHealthSettingsTab("targets")).toBe("targets");
    expect(parseHealthSettingsTab(["body", "x"])).toBe("body");
    expect(parseHealthSettingsTab("nope")).toBe("general");
  });

  it("both trackers have a Security tab after Notifications", () => {
    expect(parseHealthSettingsTab("security")).toBe("security");
    expect(parseFinanceSettingsTab("security")).toBe("security");
  });

  it("Finance parses its tabs and falls back to General", () => {
    expect(parseFinanceSettingsTab("finance")).toBe("finance");
    expect(parseFinanceSettingsTab("appearance")).toBe("appearance");
    expect(parseFinanceSettingsTab(undefined)).toBe("general");
    expect(parseFinanceSettingsTab("zzz")).toBe("general");
  });
});
