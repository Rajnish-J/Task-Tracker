import { describe, expect, it } from "vitest";

import { DEFAULT_MODEL_ID } from "@/lib/ai/model-catalog";
import { readLegacyPreferences } from "@/lib/preferences-legacy";
import {
  applyPatch,
  DEFAULT_PREFERENCES,
  isEmptyStored,
  mergePatches,
  preferencesPatchSchema,
  resolvePreferences,
} from "@/lib/preferences";

describe("resolvePreferences", () => {
  it("returns the defaults for nothing stored", () => {
    expect(resolvePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(resolvePreferences({})).toEqual(DEFAULT_PREFERENCES);
    expect(resolvePreferences([1, 2])).toEqual(DEFAULT_PREFERENCES);
  });

  it("keeps valid values", () => {
    const resolved = resolvePreferences({
      theme: "dark",
      font: "poppins",
      weekStartsOn: 0,
      taskDefaults: { priority: "HIGH", tagId: "tag1" },
      chat: { model: DEFAULT_MODEL_ID, disabledTools: [], autoSelect: false },
    });
    expect(resolved).toMatchObject({
      theme: "dark",
      font: "poppins",
      weekStartsOn: 0,
      taskDefaults: { priority: "HIGH", tagId: "tag1" },
      chat: { model: DEFAULT_MODEL_ID },
    });
  });

  it("drops invalid values one by one", () => {
    const resolved = resolvePreferences({
      theme: "purple",
      font: "poppins",
      weekStartsOn: 3,
      taskDefaults: { priority: "SOON", tagId: 5 },
      chat: { model: "no/such-model", disabledTools: ["nope", 3], autoSelect: "yes" },
    });
    expect(resolved.theme).toBe("system");
    expect(resolved.font).toBe("poppins");
    expect(resolved.weekStartsOn).toBe(1);
    expect(resolved.taskDefaults).toEqual({ priority: "MEDIUM", tagId: null });
    expect(resolved.chat).toEqual(DEFAULT_PREFERENCES.chat);
  });

  it("does not share state with the defaults", () => {
    const resolved = resolvePreferences({});
    resolved.chat.disabledTools.push("x");
    expect(DEFAULT_PREFERENCES.chat.disabledTools).toEqual([]);
  });
});

describe("preferencesPatchSchema", () => {
  it("accepts a partial patch", () => {
    expect(preferencesPatchSchema.safeParse({ theme: "light" }).success).toBe(true);
    expect(preferencesPatchSchema.safeParse({ taskDefaults: { tagId: null } }).success).toBe(true);
    expect(preferencesPatchSchema.safeParse({ chat: { autoSelect: true } }).success).toBe(true);
  });

  it("rejects unknown keys and bad values", () => {
    expect(preferencesPatchSchema.safeParse({ theme: "purple" }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ admin: true }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ weekStartsOn: 2 }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ chat: { model: "no/such-model" } }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ taskDefaults: { priority: "SOON" } }).success).toBe(false);
  });
});

describe("applyPatch and mergePatches", () => {
  it("changes only what the patch names", () => {
    const next = applyPatch(DEFAULT_PREFERENCES, { theme: "dark", taskDefaults: { priority: "HIGH" } });
    expect(next.theme).toBe("dark");
    expect(next.taskDefaults).toEqual({ priority: "HIGH", tagId: null });
    expect(next.font).toBe(DEFAULT_PREFERENCES.font);
    expect(DEFAULT_PREFERENCES.theme).toBe("system");
  });

  it("merges two patches, later wins", () => {
    expect(mergePatches({ theme: "dark", chat: { autoSelect: true } }, { theme: "light", chat: { model: DEFAULT_MODEL_ID } })).toEqual({
      theme: "light",
      chat: { autoSelect: true, model: DEFAULT_MODEL_ID },
    });
  });
});

describe("isEmptyStored", () => {
  it("is true only for nothing chosen", () => {
    expect(isEmptyStored(null)).toBe(true);
    expect(isEmptyStored({})).toBe(true);
    expect(isEmptyStored({ theme: "dark" })).toBe(false);
  });
});

describe("readLegacyPreferences", () => {
  const storage = (values: Record<string, string>) => (key: string) => values[key] ?? null;

  it("reads valid old browser values", () => {
    expect(
      readLegacyPreferences(
        storage({
          theme: "dark",
          "app-font": "poppins",
          "week-starts-on": "0",
          "task-defaults.priority": "HIGH",
          "task-defaults.tagId": "tag1",
          "chat.model": DEFAULT_MODEL_ID,
          "chat.autoSelect": "false",
          "chat.disabledTools": '["nope"]',
        }),
      ),
    ).toEqual({
      theme: "dark",
      font: "poppins",
      weekStartsOn: 0,
      taskDefaults: { priority: "HIGH", tagId: "tag1" },
      chat: { model: DEFAULT_MODEL_ID, disabledTools: [] },
    });
  });

  it("skips invalid, corrupt or missing values", () => {
    expect(readLegacyPreferences(storage({}))).toEqual({});
    expect(readLegacyPreferences(storage({ theme: "purple", "week-starts-on": "9", "chat.disabledTools": "{" }))).toEqual({});
    expect(
      readLegacyPreferences(() => {
        throw new Error("blocked");
      }),
    ).toEqual({});
  });
});

describe("reminder preferences", () => {
  it("defaults, keeps good kinds and ignores a bad one", () => {
    const { reminders } = resolvePreferences({ reminders: { water: { enabled: true, start: "08:00", end: "20:00", everyHours: 3 }, tasks: { enabled: true, time: "9" } } });
    expect(reminders.water.everyHours).toBe(3);
    expect(reminders.tasks).toEqual({ enabled: true, time: "09:00" });
    expect(reminders.quiet.enabled).toBe(false);
  });

  it("patches one kind without touching the others", () => {
    const patch = { reminders: { tasks: { enabled: false, time: "10:00" } } };
    expect(preferencesPatchSchema.safeParse(patch).success).toBe(true);
    const next = applyPatch(resolvePreferences(null), patch);
    expect(next.reminders.tasks.enabled).toBe(false);
    expect(next.reminders.payments.enabled).toBe(true);
    expect(mergePatches(patch, { reminders: { quiet: next.reminders.quiet } }).reminders).toHaveProperty("tasks");
  });
});

describe("the trackers the assistant may read", () => {
  it("are none until the user allows them, and only real ones", () => {
    expect(resolvePreferences(undefined).chat.trackers).toEqual([]);
    expect(resolvePreferences({ chat: { trackers: "finance" } }).chat.trackers).toEqual([]);
    expect(resolvePreferences({ chat: { trackers: ["finance", "nope"] } }).chat.trackers).toEqual(["finance"]);
    expect(preferencesPatchSchema.safeParse({ chat: { trackers: ["nope"] } }).success).toBe(false);
  });

  it("change without touching the other chat settings", () => {
    const before = resolvePreferences({ chat: { disabledTools: ["delete_task"] } });
    const after = applyPatch(before, { chat: { trackers: ["health"] } });
    expect(after.chat).toEqual({ ...before.chat, trackers: ["health"] });
  });
});
