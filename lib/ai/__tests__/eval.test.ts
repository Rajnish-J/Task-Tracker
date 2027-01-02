import { describe, expect, it } from "vitest";

import { actionOf } from "@/lib/ai/eval/classify";
import { PHRASES, TRACKER_PHRASES } from "@/lib/ai/eval/phrases";
import { EVERY_TOOL_NAME, TRACKERS } from "@/lib/ai/tool-catalog";

describe("the phrase set", () => {
  it("has about forty phrases, each with an expected action", () => {
    expect(PHRASES.length).toBeGreaterThanOrEqual(40);
    expect(PHRASES.every((phrase) => phrase.want.length > 0)).toBe(true);
  });

  it("covers health and finance, with actions that exist", () => {
    expect(TRACKER_PHRASES.length).toBeGreaterThanOrEqual(30);
    const known = new Set([...EVERY_TOOL_NAME, ...TRACKERS.map((tracker) => `open:${tracker}`), "none"]);
    expect(TRACKER_PHRASES.flatMap((phrase) => phrase.want).filter((want) => !known.has(want))).toEqual([]);
    expect(actionOf("save_water", { waterId: "w" })).toBe("save_water");
    expect(actionOf("open_tracker", { tracker: "finance" })).toBe("open:finance");
  });

  it("names an action the same before and after tools are merged", () => {
    expect(actionOf("create_task", { projectId: "p" })).toBe(actionOf("save_task", { projectId: "p", columnId: "c" }));
    expect(actionOf("move_task", {})).toBe(actionOf("save_task", { taskId: "t", columnId: "c" }));
    expect(actionOf("update_task", {})).toBe(actionOf("save_task", { taskId: "t" }));
    expect(actionOf("create_story_tasks")).toBe(actionOf("add_checklist_items"));
    expect(actionOf("toggle_story_task")).toBe(actionOf("update_checklist_items"));
    expect(actionOf("update_column", {})).toBe(actionOf("save_column", { columnId: "c" }));
  });
});
