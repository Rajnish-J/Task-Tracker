import { describe, expect, it } from "vitest";

import {
  dropUnanswered,
  hasText,
  hasToolCall,
  messageText,
  normalizeStoredMessages,
  noteUnfinished,
  storedToolCalls,
  storedToolNames,
  storedToolResults,
} from "@/lib/ai/history";

const legacyCall = { type: "tool_use", id: "t1", name: "create_task", input: { title: "A" } };
const legacyResult = { type: "tool_result", tool_use_id: "t1", content: "Created", is_error: true };
const call = { type: "tool-call", toolCallId: "t2", toolName: "move_task", input: { taskId: "1" } };
const result = {
  type: "tool-result",
  toolCallId: "t2",
  toolName: "move_task",
  output: { type: "error-text", value: "No such task" },
  _durationMs: 40,
};

describe("normalizeStoredMessages", () => {
  it("converts Anthropic blocks, moving tool results to a tool message", () => {
    expect(
      normalizeStoredMessages([
        { role: "user", content: "  make A  " },
        { role: "assistant", content: [legacyCall] },
        { role: "user", content: [legacyResult] },
      ]),
    ).toEqual([
      { role: "user", content: "make A" },
      {
        role: "assistant",
        content: [{ type: "tool-call", toolCallId: "t1", toolName: "create_task", input: { title: "A" } }],
      },
      {
        role: "tool",
        content: [
          { type: "tool-result", toolCallId: "t1", toolName: "create_task", output: { type: "text", value: "Created" } },
        ],
      },
    ]);
  });

  it("strips UI-only fields from current rows", () => {
    const [, tool] = normalizeStoredMessages([
      { role: "assistant", content: [call] },
      { role: "tool", content: [result] },
    ]);
    expect(JSON.stringify(tool)).not.toContain("_durationMs");
    expect(tool).toMatchObject({ role: "tool", content: [{ output: { type: "text", value: "No such task" } }] });
  });

  it("drops rows with nothing replayable", () => {
    expect(
      normalizeStoredMessages([
        { role: "user", content: "   " },
        { role: "user", content: null },
        { role: "assistant", content: [{ type: "reasoning", text: "hm" }] },
        { role: "user", content: [call] },
        { role: "assistant", content: [{ type: "text", text: "  " }] },
      ]),
    ).toEqual([]);
  });
});

describe("reading stored messages", () => {
  it("reads text and tool calls", () => {
    const message = normalizeStoredMessages([
      { role: "assistant", content: [{ type: "text", text: "Done" }, call] },
    ])[0];
    expect(messageText(message)).toBe("Done");
    expect(hasText(message)).toBe(true);
    expect(hasToolCall(message)).toBe(true);
    expect(hasToolCall({ role: "user", content: "x" })).toBe(false);
  });

  it("reads calls and failed actions in both shapes", () => {
    expect(storedToolCalls([legacyCall, call]).map((c) => c.name)).toEqual(["create_task", "move_task"]);
    expect(storedToolNames([legacyCall])).toEqual(["create_task"]);
    expect(storedToolResults([legacyResult, result])).toEqual([
      { id: "t1", text: "Created", isError: true, durationMs: null },
      { id: "t2", text: "No such task", isError: true, durationMs: 40 },
    ]);
    expect(storedToolCalls("text")).toEqual([]);
    expect(storedToolResults(null)).toEqual([]);
  });
});

describe("the saved success flag", () => {
  const plain = { ...result, output: { type: "text", value: "No such task" } };
  const failed = { ...plain, _ok: false };

  it("marks a failed action when the chat is reloaded", () => {
    expect(storedToolResults([failed])[0].isError).toBe(true);
    expect(storedToolResults([{ ...plain, _ok: true }, plain]).map((r) => r.isError)).toEqual([false, false]);
  });

  it("never reaches the provider", () => {
    expect(JSON.stringify(normalizeStoredMessages([{ role: "tool", content: [failed] }]))).not.toContain("_ok");
  });
});

describe("dropUnanswered", () => {
  it("leaves out a message that got no reply, keeping the newest", () => {
    const user = (content: string) => ({ role: "user" as const, content });
    const reply = { role: "assistant" as const, content: "ok" };
    expect(
      dropUnanswered([user("a"), reply, user("create task A"), user("create task B")]),
    ).toEqual([user("a"), reply, user("create task B")]);
  });
});

describe("noteUnfinished", () => {
  const user = (content: string, turnId?: string) => ({ role: "user", content, turnId });

  it("tells the model not to continue a stopped or failed request", () => {
    const rows = [
      user("delete everything", "t1"),
      user("make A", "t2"),
      { role: "assistant", content: "half", turnId: "t2" },
      user("hello", "t3"),
    ];
    const noted = noteUnfinished(rows, new Map([["t1", "stopped"], ["t2", "failed"]]));
    const messages = dropUnanswered(normalizeStoredMessages(noted));
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant", "assistant", "user"]);
    expect(JSON.stringify(messages[1])).toContain("stopped by the user");
    expect(JSON.stringify(messages[4])).toContain("failed");
  });

  it("leaves finished and untracked messages alone", () => {
    const rows = [user("old"), user("new", "t1")];
    expect(noteUnfinished(rows, new Map())).toEqual(rows);
  });
});
