import { describe, expect, it } from "vitest";

import { actionOf } from "@/lib/ai/eval/classify";
import { PHRASES } from "@/lib/ai/eval/phrases";

describe("the phrase set", () => {
  it("has about forty phrases, each with an expected action", () => {
    expect(PHRASES.length).toBeGreaterThanOrEqual(40);
    expect(PHRASES.every((phrase) => phrase.want.length > 0)).toBe(true);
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
