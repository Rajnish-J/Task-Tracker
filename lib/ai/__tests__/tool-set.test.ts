import type { ToolSet } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createToolRuntime } from "@/lib/ai/tool-set";
import { executeTool } from "@/lib/ai/tools";

vi.mock("@/lib/ai/tools", () => ({
  CHAT_TOOLS: [
    {
      name: "create_task",
      description: "Create",
      input_schema: {
        type: "object",
        properties: {
          title: { type: "string" },
          priority: { type: "string", enum: ["LOW", "HIGH"] },
          items: {
            type: "array",
            items: { type: "object", properties: { title: { type: "string" }, note: { type: "string" } }, required: ["title"] },
          },
        },
        required: ["title", "items"],
      },
    },
    { name: "list_projects", description: "List", input_schema: { type: "object", properties: {} } },
  ],
  executeTool: vi.fn(),
}));

const execute = vi.mocked(executeTool);
const run = (tools: ToolSet, name: string, id = "c1") =>
  tools[name].execute!({}, { toolCallId: id, messages: [], context: {} } as never);
const schema = (tools: ToolSet) =>
  (tools.create_task.inputSchema as { jsonSchema: any }).jsonSchema; // eslint-disable-line @typescript-eslint/no-explicit-any

// Braces matter: a function returned from beforeEach runs as its teardown.
beforeEach(() => {
  execute.mockReset();
});

describe("createToolRuntime", () => {
  it("offers only the allowed tools: all with no list, none with an empty one", () => {
    expect(Object.keys(createToolRuntime("u", ["list_projects"]).tools)).toEqual(["list_projects"]);
    expect(Object.keys(createToolRuntime("u").tools)).toEqual(["create_task", "list_projects"]);
    expect(createToolRuntime("u", []).tools).toEqual({});
  });

  it("lets optional fields be null, including nested ones", () => {
    const { properties } = schema(createToolRuntime("u").tools);
    expect(properties.title.type).toBe("string");
    expect(properties.priority).toMatchObject({ type: ["string", "null"], enum: ["LOW", "HIGH", null] });
    expect(properties.items.items.properties.note.type).toEqual(["string", "null"]);
    expect(properties.items.items.properties.title.type).toBe("string");
  });

  it("records a change, and caps a long result", async () => {
    execute.mockResolvedValue({ content: "x".repeat(7_000), isError: false });
    const runtime = createToolRuntime("u");
    const output = await run(runtime.tools, "create_task");
    expect(output).toHaveLength(6_000);
    expect(runtime.didMutate()).toBe(true);
    expect(runtime.calls.get("c1")).toMatchObject({ ok: true, resultTruncated: true });
    expect(execute).toHaveBeenCalledWith("create_task", {}, "u", undefined);
  });

  it("does not count reads as changes", async () => {
    execute.mockResolvedValue({ content: "[]", isError: false });
    const runtime = createToolRuntime("u");
    await run(runtime.tools, "list_projects");
    expect(runtime.didMutate()).toBe(false);
  });

  it("marks a reported failure and hands the message to the model", async () => {
    execute.mockResolvedValue({ content: "Title too short", isError: true });
    const runtime = createToolRuntime("u");
    expect(await run(runtime.tools, "create_task")).toBe("Title too short");
    expect(runtime.failed.has("c1")).toBe(true);
    expect(runtime.didMutate()).toBe(false);
  });

  it("records a thrown failure and rethrows", async () => {
    execute.mockRejectedValue(new Error("connection lost"));
    const runtime = createToolRuntime("u");
    await expect(run(runtime.tools, "create_task")).rejects.toThrow("connection lost");
    expect(runtime.calls.get("c1")).toMatchObject({ ok: false, result: "connection lost" });
  });
});
