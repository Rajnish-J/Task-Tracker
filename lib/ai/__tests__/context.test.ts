import { describe, expect, it, vi } from "vitest";

import { contextBlock, todayLine, withContext } from "@/lib/ai/context";
import { buildSystemPrompt } from "@/lib/ai/system-prompt";

vi.mock("@/lib/db", () => ({ db: {} }));

describe("the date the model is given", () => {
  // 1 AM on 26 December in India is still the 25th in UTC.
  const now = new Date("2026-12-25T19:30:00.000Z");

  it("is the user's today, not the server's", () => {
    expect(todayLine("Asia/Kolkata", now)).toBe("Today is Saturday 2026-12-26 (time zone Asia/Kolkata).");
  });

  it("falls back to UTC for a missing or unknown zone", () => {
    expect(todayLine(undefined, now)).toContain("2026-12-25 (time zone UTC)");
    expect(todayLine("Mars/Olympus", now)).toContain("(time zone UTC)");
  });
});

describe("the start of the prompt", () => {
  it("is identical for two messages, whatever the workspace holds", () => {
    expect(buildSystemPrompt()).toBe(buildSystemPrompt());
    expect(buildSystemPrompt()).not.toContain("<context>\n");
  });

  it("puts what changes in front of the newest user message only", () => {
    const history = [
      { role: "user", content: "first" },
      { role: "assistant", content: "done" },
      { role: "user", content: [{ type: "text", text: "second" }] },
    ] as never[];
    const sent = withContext(history, contextBlock("SNAPSHOT", { timeZone: "UTC" }));
    expect(sent.slice(0, 2)).toEqual(history.slice(0, 2));
    expect(sent[2].content).toEqual([
      { type: "text", text: expect.stringContaining("SNAPSHOT") },
      { type: "text", text: "second" },
    ]);
  });
});
