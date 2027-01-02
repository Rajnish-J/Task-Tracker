import { describe, expect, it, vi } from "vitest";

import {
  ALL_TOOL_NAMES,
  chatPathOf,
  isChatPage,
  MUTATION_TOOL_NAMES,
  READ_TOOL_NAMES,
  resolveDisabledTools,
  resolveEnabledTools,
  toolMetaFor,
  TRACKER_TOOL_NAMES,
  trackerOfPage,
} from "@/lib/ai/tool-catalog";
import { createToolRuntime } from "@/lib/ai/tool-set";
import { CHAT_TOOLS, TRACKER_TOOLS } from "@/lib/ai/tools";
import { FINANCE_CHANGE_TOOLS } from "@/lib/ai/tools/finance";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/auth", () => ({ auth: {} }));

describe("the tool definitions", () => {
  it("cost under 1,800 tokens together, at about four characters a token", () => {
    const sent = Object.entries(createToolRuntime("u").tools).map(([name, tool]) => ({
      name,
      description: tool.description,
      parameters: (tool.inputSchema as { jsonSchema: unknown }).jsonSchema,
    }));
    expect(JSON.stringify(sent).length / 4).toBeLessThan(1_800);
  });

  it.each(["health", "finance"] as const)("of %s cost under 2,000 tokens", (tracker) => {
    const runtime = createToolRuntime("u", undefined, undefined, undefined, undefined, {
      allowed: [tracker],
      open: [tracker],
      describe: async () => ({ content: "" }),
      timeZone: null,
    });
    const sent = runtime.activeTools().map((name) => ({
      name,
      description: runtime.tools[name].description,
      parameters: (runtime.tools[name].inputSchema as { jsonSchema: unknown }).jsonSchema,
    }));
    expect(sent.length).toBeGreaterThan(10);
    expect(JSON.stringify(sent).length / 4).toBeLessThan(2_000);
  });

  it("of each tracker match its catalog", () => {
    for (const tracker of ["tasks", "health", "finance"] as const) {
      expect(TRACKER_TOOLS[tracker].map((tool) => tool.name).sort()).toEqual([...TRACKER_TOOL_NAMES[tracker]].sort());
    }
  });

  it("of finance either only read, or wait for the user", () => {
    const reads = TRACKER_TOOL_NAMES.finance.filter((name) => READ_TOOL_NAMES.includes(name));
    expect([...reads, ...FINANCE_CHANGE_TOOLS].sort()).toEqual([...TRACKER_TOOL_NAMES.finance].sort());
  });

  it("match the catalog the tools dialog shows", () => {
    expect(CHAT_TOOLS.map((tool) => tool.name)).toEqual(ALL_TOOL_NAMES);
  });
});

it("knows which tracker a page belongs to", () => {
  expect(["/health/water", "/finance", "/projects/p1", "/chat/c1", "/healthy"].map(trackerOfPage)).toEqual([
    "health", "finance", "tasks", undefined, "tasks",
  ]);
});

it("keeps a chat inside the tracker it was opened from", () => {
  expect(["/health/water", "/finance/chat/c1", "/projects/p1", "/chat/c1"].map(chatPathOf)).toEqual([
    "/health/chat", "/finance/chat", "/chat", "/chat",
  ]);
  expect(["/chat", "/chat/c1", "/chats", "/health/chat/c1", "/finance/chat"].every(isChatPage)).toBe(true);
  expect(["/", "/health", "/finance/transactions", "/projects/chat"].some(isChatPage)).toBe(false);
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
