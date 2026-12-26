import { describe, expect, it } from "vitest";

import { normalizeStoredMessages, storedToolResults } from "@/lib/ai/history";
import type { ToolCallRecord } from "@/lib/ai/tool-set";
import { createTurnRecorder } from "@/lib/ai/turn-recorder";

type Saved = { role: string; content: unknown; text: string | null };

function setup(calls = new Map<string, ToolCallRecord>()) {
  const rows: Saved[] = [];
  const answering = { model: "first" };
  const recorder = createTurnRecorder(async (messages) => {
    rows.push(...messages);
  }, calls, () => answering.model);
  return { rows, recorder, calls, answering };
}

const record = (ok: boolean): ToolCallRecord => ({
  name: "create_task",
  input: { title: "A" },
  durationMs: 5,
  ok,
  result: ok ? "Created" : "No such column",
  resultTruncated: false,
});

const step = (stepNumber: number, text: string) => ({
  stepNumber,
  response: { messages: [{ role: "assistant", content: [{ type: "text" as const, text }] }] },
  usage: { inputTokens: 10, inputTokenDetails: { cacheReadTokens: 4 }, outputTokens: 2 },
});

describe("turn recorder", () => {
  it("saves each step once, as it ends", async () => {
    const { rows, recorder } = setup();
    await recorder.stepEnd(step(0, "one"));
    expect(rows.map((r) => r.text)).toEqual(["one"]);
    await recorder.complete([step(0, "one"), step(1, "two")]);
    expect(rows.map((r) => r.text)).toEqual(["one", "two"]);
    expect(recorder.usage).toEqual({ inputTokens: 20, cachedInputTokens: 8, outputTokens: 4 });
  });

  it("counts each step's tokens for the model that wrote it", async () => {
    const { recorder, answering } = setup();
    await recorder.stepEnd(step(0, "one"));
    answering.model = "backup";
    await recorder.complete([step(0, "one"), step(1, "two")]);
    const each = { inputTokens: 10, cachedInputTokens: 4, outputTokens: 2 };
    expect([...recorder.usageByModel]).toEqual([["first", each], ["backup", each]]);
  });

  it("keeps the text of an unfinished step, and only of that one", async () => {
    const { rows, recorder } = setup();
    recorder.text("done ");
    recorder.stepRead();
    recorder.text("half a sent");
    await recorder.stepEnd(step(0, "done "));
    await recorder.interrupt();
    expect(rows.map((r) => r.text)).toEqual(["done", "half a sent"]);
  });

  it("keeps an action that ran in the unfinished step, with its outcome", async () => {
    const { rows, recorder, calls } = setup();
    calls.set("t1", record(false));
    await recorder.interrupt();
    expect(rows.map((r) => r.role)).toEqual(["assistant", "tool"]);
    expect(storedToolResults(rows[1].content)).toMatchObject([
      { id: "t1", text: "No such column", isError: true, durationMs: 5 },
    ]);
    // It replays to the provider as a complete call and result.
    expect(normalizeStoredMessages(rows).map((m) => m.role)).toEqual(["assistant", "tool"]);
  });

  it("saves nothing for a reply that produced nothing", async () => {
    const { rows, recorder } = setup();
    await recorder.interrupt();
    expect(rows).toEqual([]);
  });

  it("reports a failed write", async () => {
    const recorder = createTurnRecorder(async () => {
      throw new Error("db down");
    }, new Map(), () => "m");
    await expect(recorder.complete([step(0, "one")])).rejects.toThrow("db down");
  });
});
