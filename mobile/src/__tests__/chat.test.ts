import type { ChatMessageView } from "@/lib/ai/chat-types";
import { parseInline } from "@/lib/ai/markdown";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import { DEFAULT_PREFERENCES } from "@/lib/preferences";
import { applyEvent, chatRequest } from "~/lib/chat/messages";
import { createSseParser } from "~/lib/chat/sse";

const reply: ChatMessageView = { id: "r", role: "assistant", text: "", toolCalls: [] };

test("frames split across chunks are parsed once, and bad ones skipped", () => {
  const parse = createSseParser();
  expect(parse('event: text\ndata: {"del')).toEqual([]);
  expect(parse('ta":"Hi"}\n\nevent: x\ndata: nope\n\nevent: done\n')).toEqual([{ event: "text", data: { delta: "Hi" } }]);
  expect(parse('data: {"mutated":true}\n\n')).toEqual([{ event: "done", data: { mutated: true } }]);
});

test("text is appended and tool results match their call id", () => {
  let m = applyEvent(reply, { event: "text", data: { delta: "a" } });
  m = applyEvent(m, { event: "text", data: { delta: "b" } });
  for (const id of ["1", "2"]) m = applyEvent(m, { event: "tool", data: { state: "start", id, name: "create_task", args: {} } });
  m = applyEvent(m, { event: "tool", data: { state: "end", id: "2", ok: false, result: "no", durationMs: 5 } });
  expect(m.text).toBe("ab");
  expect(m.toolCalls.map((c) => [c.id, c.state, c.result])).toEqual([["1", "running", null], ["2", "error", "no"]]);
});

test("the request sends a tool list only when something is switched off", () => {
  expect(chatRequest("hi", null, DEFAULT_PREFERENCES.chat)).toMatchObject({ conversationId: undefined, enabledTools: undefined, autoSelect: true });
  const body = chatRequest("hi", "c1", { ...DEFAULT_PREFERENCES.chat, disabledTools: [ALL_TOOL_NAMES[0]] });
  expect(body.enabledTools).toEqual(ALL_TOOL_NAMES.slice(1));
});

test("inline markdown keeps a sentence's punctuation out of a bare link", () => {
  expect(parseInline("**b** see https://a.co/x.")).toEqual([
    { kind: "bold", text: "b" },
    { kind: "text", text: " see " },
    { kind: "link", text: "https://a.co/x", href: "https://a.co/x" },
    { kind: "text", text: "." },
  ]);
});
