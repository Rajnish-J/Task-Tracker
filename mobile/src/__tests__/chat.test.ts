import type { ChatMessageView } from "@/lib/ai/chat-types";
import { applyEvent } from "@/lib/ai/client/messages";
import { createSseParser } from "@/lib/ai/client/sse";
import { parseInline } from "@/lib/ai/markdown";

// The reader and updater are shared with the web, and tested there
// (lib/ai/client). This checks that they run in the app's own setup.
test("the app reads a reply with the shared code", () => {
  const reply: ChatMessageView = { id: "r", role: "assistant", text: "", toolCalls: [] };
  const events = createSseParser()('event: text\ndata: {"delta":"Hi"}\n\n');
  expect(events.reduce(applyEvent, reply).text).toBe("Hi");
});

test("inline markdown keeps a sentence's punctuation out of a bare link", () => {
  expect(parseInline("**b** see https://a.co/x.")).toEqual([
    { kind: "bold", text: "b" },
    { kind: "text", text: " see " },
    { kind: "link", text: "https://a.co/x", href: "https://a.co/x" },
    { kind: "text", text: "." },
  ]);
});
