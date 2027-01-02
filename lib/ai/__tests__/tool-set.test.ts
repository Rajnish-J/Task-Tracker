import type { ToolSet } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createToolRuntime, type Gate } from "@/lib/ai/tool-set";
import { executeTool } from "@/lib/ai/tools";

vi.mock("@/lib/ai/tools", () => {
  const CHAT_TOOLS = [
    {
      name: "delete_task",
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
    { name: "get_task", description: "List", input_schema: { type: "object", properties: {} } },
  ];
  const named = (name: string) => ({ name, description: "", input_schema: { type: "object", properties: {} } });
  return {
    CHAT_TOOLS,
    TRACKER_TOOLS: {
      tasks: CHAT_TOOLS,
      health: [named("get_health_day"), named("save_water")],
      finance: [named("get_accounts"), named("add_transactions")],
    },
    executeTool: vi.fn(),
  };
});

const execute = vi.mocked(executeTool);
const run = (tools: ToolSet, name: string, id = "c1") =>
  tools[name].execute!({}, { toolCallId: id, messages: [], context: {} } as never);
const schema = (tools: ToolSet) =>
  (tools.delete_task.inputSchema as { jsonSchema: any }).jsonSchema; // eslint-disable-line @typescript-eslint/no-explicit-any

// Braces matter: a function returned from beforeEach runs as its teardown.
beforeEach(() => {
  execute.mockReset();
});

describe("createToolRuntime", () => {
  it("offers only the allowed tools: all with no list, none with an empty one", () => {
    expect(Object.keys(createToolRuntime("u", ["get_task"]).tools)).toEqual(["get_task"]);
    expect(Object.keys(createToolRuntime("u").tools)).toEqual(["delete_task", "get_task"]);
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
    const output = await run(runtime.tools, "delete_task");
    expect(output).toHaveLength(6_000);
    expect(runtime.didMutate()).toBe(true);
    expect(runtime.calls.get("c1")).toMatchObject({ ok: true, resultTruncated: true });
    expect(execute).toHaveBeenCalledWith("delete_task", {}, "u", undefined, undefined);
  });

  it("does not count reads as changes", async () => {
    execute.mockResolvedValue({ content: "[]", isError: false });
    const runtime = createToolRuntime("u");
    await run(runtime.tools, "get_task");
    expect(runtime.didMutate()).toBe(false);
  });

  it("marks a reported failure and hands the message to the model", async () => {
    execute.mockResolvedValue({ content: "Title too short", isError: true });
    const runtime = createToolRuntime("u");
    expect(await run(runtime.tools, "delete_task")).toBe("Title too short");
    expect(runtime.failed.has("c1")).toBe(true);
    expect(runtime.didMutate()).toBe(false);
  });

  it("records a thrown failure and rethrows", async () => {
    execute.mockRejectedValue(new Error("connection lost"));
    const runtime = createToolRuntime("u");
    await expect(run(runtime.tools, "delete_task")).rejects.toThrow("connection lost");
    expect(runtime.calls.get("c1")).toMatchObject({ ok: false, result: "connection lost" });
  });
});

describe("the trackers of a reply", () => {
  const describeTracker = vi.fn(async () => ({ content: "FINANCE TRACKER" }));
  const runtime = (access: object = {}, enabled?: string[], gate?: Gate) =>
    createToolRuntime("u", enabled, undefined, "2027-01-02", gate, {
      allowed: ["tasks", "health", "finance"],
      open: ["health"],
      describe: describeTracker,
      timeZone: "Asia/Kolkata",
      ...access,
    });
  const open = (tools: ToolSet, tracker: string) =>
    tools.open_tracker.execute!({ tracker }, { toolCallId: "o", messages: [], context: {} } as never);

  it("are only tasks for a client that says nothing of them", () => {
    const { tools, activeTools } = createToolRuntime("u");
    expect(Object.keys(tools)).toEqual(["delete_task", "get_task"]);
    expect(activeTools()).toEqual(["delete_task", "get_task"]);
  });

  it("send the open ones, and another's tools once it is opened", async () => {
    const { tools, activeTools, didMutate } = runtime();
    expect(activeTools()).toEqual(["get_health_day", "save_water", "open_tracker"]);
    expect(await open(tools, "finance")).toBe("FINANCE TRACKER");
    expect(activeTools()).toEqual(["get_health_day", "save_water", "get_accounts", "add_transactions", "open_tracker"]);
    expect(didMutate()).toBe(false);
  });

  it("give one the user has not allowed no tools, even when it is asked for", async () => {
    const { tools, activeTools } = runtime({ allowed: ["tasks"], open: ["tasks", "finance"] });
    expect(Object.keys(tools)).toEqual(["delete_task", "get_task", "open_tracker"]);
    await open(tools, "finance");
    expect(activeTools()).toEqual(["delete_task", "get_task", "open_tracker"]);
  });

  it("leave out open_tracker when there is nothing else to open", () => {
    expect(runtime({}, ["save_water"]).activeTools()).toEqual(["save_water"]);
    expect(runtime({}, []).tools).toEqual({});
  });

  it("pass on the user's day and time zone", async () => {
    execute.mockResolvedValue({ content: "{}" });
    await run(runtime().tools, "save_water");
    expect(execute).toHaveBeenCalledWith("save_water", {}, "u", "2027-01-02", "Asia/Kolkata");
  });

  it("mark a held change that could not work as failed, and count a part done", async () => {
    const held = runtime({}, undefined, async () => ({ content: "amount: too small", isError: true }));
    await run(held.tools, "add_transactions");
    expect(held.failed.has("c1")).toBe(true);
    expect(execute).not.toHaveBeenCalled();

    execute.mockResolvedValue({ content: "Only the first", isError: true, changed: true });
    const part = runtime();
    await run(part.tools, "save_water");
    expect(part.didMutate()).toBe(true);
  });
});
