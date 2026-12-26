import { describe, expect, it } from "vitest";

import {
  applyEvent,
  changedData,
  countChanges,
  alreadyDoneText,
  chatRequest,
  wasCutShort,
  markInterrupted,
  replyPieces,
  settleReply,
} from "@/lib/ai/client/messages";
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

  it("keeps text and actions in the order they happened", () => {
    const events = [
      { event: "text", data: { delta: "Looking first." } },
      { event: "tool", data: { state: "start", id: "1", name: "list_sections", args: {} } },
      { event: "text", data: { delta: "Now " } },
      { event: "text", data: { delta: "done." } },
    ];
    const m = events.reduce(applyEvent, reply);
    expect(m.text).toBe("Looking first.\n\nNow done.");
    expect(replyPieces(m).map((p) => (p.type === "text" ? p.text : p.call.id))).toEqual([
      "Looking first.",
      "1",
      "Now done.",
    ]);
    // The server already separated the paragraphs.
    expect([...events.slice(0, 2), { event: "text", data: { delta: "\n\nNext" } }].reduce(applyEvent, reply).text).toBe(
      "Looking first.\n\nNext",
    );
  });

  it("draws actions then text when there are no parts", () => {
    expect(replyPieces({ ...reply, text: "hi" })).toEqual([{ type: "text", text: "hi" }]);
  });

  it("leaves no action running when the connection drops", () => {
    const running = applyEvent(reply, { event: "tool", data: { state: "start", id: "1", name: "create_task" } });
    expect(markInterrupted(running).toolCalls[0]).toMatchObject({ state: "error" });
    expect(markInterrupted(reply)).toBe(reply);
  });

  it("counts only actions that changed something and worked", () => {
    const run = (name: string, ok: boolean) =>
      [
        { event: "tool", data: { state: "start", id: "1", name } },
        { event: "tool", data: { state: "end", id: "1", name, ok } },
      ].reduce(applyEvent, reply);
    expect(changedData(run("create_task", true))).toBe(true);
    expect(changedData(run("create_task", false))).toBe(false);
    expect(changedData(run("list_sections", true))).toBe(false);
    expect(changedData(undefined)).toBe(false);
    expect(countChanges(run("create_task", true))).toBe(1);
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

  it("says beside Retry what will not run again", () => {
    const call = { id: "1", name: "save_task", args: {}, argsTruncated: false, result: "", resultTruncated: false, state: "ok" as const, durationMs: 1 };
    const cut = { id: "r", role: "assistant" as const, text: "", status: "stopped" as const, toolCalls: [call] };
    expect(wasCutShort(cut)).toBe(true);
    expect(wasCutShort({ ...cut, status: undefined })).toBe(false);
    expect(alreadyDoneText(cut)).toBe("1 action is already done and will not be repeated.");
    expect(alreadyDoneText({ ...cut, toolCalls: [] })).toBe("");
    expect(chatRequest("hi", "c", DEFAULT_PREFERENCES.chat, "t1", true)).toMatchObject({ retry: true });
  });

  it("sends a tool list only when something is switched off", () => {
    expect(chatRequest("hi", null, DEFAULT_PREFERENCES.chat, "t1")).toMatchObject({
      conversationId: undefined,
      enabledTools: undefined,
      turnId: "t1",
    });
    const body = chatRequest("hi", "c1", { ...DEFAULT_PREFERENCES.chat, disabledTools: [ALL_TOOL_NAMES[0]] });
    expect(body.enabledTools).toEqual(ALL_TOOL_NAMES.slice(1));
  });
});
