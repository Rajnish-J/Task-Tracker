import { describe, expect, it } from "vitest";

import { applyEvent, chatRequest, settleReply } from "@/lib/ai/client/messages";
import { createSseParser } from "@/lib/ai/client/sse";
import type { ChatMessageView } from "@/lib/ai/chat-types";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";

const reply: ChatMessageView = { id: "r", role: "assistant", text: "", toolCalls: [] };
const question: ChatMessageView = { id: "q", role: "user", text: "hi", toolCalls: [] };

describe("stream reader", () => {
  it("parses frames split across chunks once, and skips bad ones", () => {
    const parse = createSseParser();
    expect(parse('event: text\ndata: {"del')).toEqual([]);
    expect(parse('ta":"Hi"}\n\nevent: x\ndata: nope\n\nevent: done\n')).toEqual([
      { event: "text", data: { delta: "Hi" } },
    ]);
    expect(parse('data: {"mutated":true}\n\n')).toEqual([{ event: "done", data: { mutated: true } }]);
  });
});

describe("message updater", () => {
  it("appends text and matches tool results to their call id", () => {
    let m = applyEvent(reply, { event: "text", data: { delta: "a" } });
    m = applyEvent(m, { event: "text", data: { delta: "b" } });
    for (const id of ["1", "2"]) {
      m = applyEvent(m, { event: "tool", data: { state: "start", id, name: "create_task", args: {} } });
    }
    m = applyEvent(m, { event: "tool", data: { state: "end", id: "2", ok: false, result: "no", durationMs: 5 } });
    expect(m.text).toBe("ab");
    expect(m.toolCalls.map((c) => [c.id, c.state, c.result])).toEqual([
      ["1", "running", null],
      ["2", "error", "no"],
    ]);
  });

  it("records how a reply ended, and leaves it alone otherwise", () => {
    expect(applyEvent(reply, { event: "error", data: { message: "Busy" } })).toMatchObject({
      status: "failed",
      error: "Busy",
    });
    expect(applyEvent(reply, { event: "done", data: { status: "stopped" } }).status).toBe("stopped");
    expect(applyEvent(reply, { event: "done", data: { saved: true } })).toBe(reply);
    expect(applyEvent(reply, { event: "meta", data: {} })).toBe(reply);
  });

  it("drops an empty reply and keeps its outcome on the question", () => {
    const failed: ChatMessageView = { ...reply, status: "failed", error: "Busy" };
    expect(settleReply([question, failed], "q", "r")).toEqual([
      { ...question, status: "failed", error: "Busy" },
    ]);
    const half = { ...failed, text: "half" };
    expect(settleReply([question, half], "q", "r")).toEqual([question, half]);
  });

  it("sends a tool list only when something is switched off", () => {
    expect(chatRequest("hi", null, DEFAULT_PREFERENCES.chat, "t1")).toMatchObject({
      conversationId: undefined,
      enabledTools: undefined,
      autoSelect: true,
      turnId: "t1",
    });
    const body = chatRequest("hi", "c1", { ...DEFAULT_PREFERENCES.chat, disabledTools: [ALL_TOOL_NAMES[0]] });
    expect(body.enabledTools).toEqual(ALL_TOOL_NAMES.slice(1));
  });
});
