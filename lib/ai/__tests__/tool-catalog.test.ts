import { describe, expect, it, vi } from "vitest";

import {
  ALL_TOOL_NAMES,
  MUTATION_TOOL_NAMES,
  resolveDisabledTools,
  resolveEnabledTools,
  toolMetaFor,
} from "@/lib/ai/tool-catalog";
import { createToolRuntime } from "@/lib/ai/tool-set";
import { CHAT_TOOLS } from "@/lib/ai/tools";

vi.mock("@/lib/db", () => ({ db: {} }));

describe("the tool definitions", () => {
  it("cost under 1,800 tokens together, at about four characters a token", () => {
    const sent = Object.entries(createToolRuntime("u").tools).map(([name, tool]) => ({
      name,
      description: tool.description,
      parameters: (tool.inputSchema as { jsonSchema: unknown }).jsonSchema,
    }));
    expect(JSON.stringify(sent).length / 4).toBeLessThan(1_800);
  });

  it("match the catalog the tools dialog shows", () => {
    expect(CHAT_TOOLS.map((tool) => tool.name)).toEqual(ALL_TOOL_NAMES);
  });
});

describe("former tool names", () => {
  it("still label the actions in old chats", () => {
    expect(toolMetaFor("create_task")?.label).toBe(toolMetaFor("save_task")?.label);
    expect(MUTATION_TOOL_NAMES.has("create_story_tasks")).toBe(true);
    expect(MUTATION_TOOL_NAMES.has("list_projects")).toBe(false);
  });

  it("allow a merged tool for an older app only when all it replaced is on", () => {
    expect(resolveEnabledTools(["create_task", "update_task", "move_task"])).toEqual(["save_task"]);
    expect(resolveEnabledTools(["create_task", "move_task"])).toEqual([]);
    expect(resolveEnabledTools(["create_task", "get_project_board"])).toEqual([
      "find_tasks",
      "get_project_board",
    ]);
  });

  it("do not switch on anything a current app left off", () => {
    expect(resolveEnabledTools(["get_project_board"])).toEqual(["get_project_board"]);
  });

  it("carry a saved off switch to the merged tool, in both kinds of name", () => {
    expect(resolveDisabledTools(["move_task", "nope"])).toEqual([
      "save_task",
      "create_task",
      "update_task",
      "move_task",
    ]);
    expect(resolveDisabledTools(["get_project_board"])).toEqual(["get_project_board"]);
  });
});
