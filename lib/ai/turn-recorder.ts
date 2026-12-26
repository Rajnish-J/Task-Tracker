import type { ModelMessage } from "ai";

import { messageText } from "@/lib/ai/history";
import type { ToolCallRecord } from "@/lib/ai/tool-set";
import type { NewMessage } from "@/lib/ai/turn-store";

// Saves a reply as it happens (CHAT-TURN-02): each step when it ends, and, when
// the reply is cut short, whatever the unfinished step had produced.

export type SaveMessages = (messages: NewMessage[]) => Promise<unknown>;

type FinishedStep = {
  stepNumber: number;
  response: { messages: readonly { role: string; content: ModelMessage["content"] }[] };
  usage?: {
    inputTokens?: number;
    inputTokenDetails?: { cacheReadTokens?: number };
    outputTokens?: number;
  };
};

export type Tokens = { inputTokens: number; cachedInputTokens: number; outputTokens: number };

const noTokens = (): Tokens => ({ inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 });

export function createTurnRecorder(
  save: SaveMessages,
  calls: ReadonlyMap<string, ToolCallRecord>,
  // The model answering now: a reply can move to the backup between steps.
  model: () => string,
) {
  const savedSteps = new Set<number>();
  const savedCalls = new Set<string>();
  // Streamed text by step, for the steps that never finish.
  const streamed: string[] = [];
  const usage = noTokens();
  const usageByModel = new Map<string, Tokens>();
  let reading = 0;
  let closed = false;
  // One write at a time, so the messages keep their order.
  let queue = Promise.resolve();
  let failure: unknown;

  const write = (messages: NewMessage[]) => {
    queue = queue
      .then(async () => void (await save(messages)))
      .catch((error) => {
        failure ??= error;
      });
  };

  const settle = async () => {
    await queue;
    if (failure) throw failure;
  };

  // Tool timings and failures exist only in memory, so a replayed conversation
  // would lose them. Stamped onto each stored tool-result block as _durationMs
  // and _ok — UI-only fields that lib/ai/history.ts strips when it rebuilds
  // messages for the provider.
  const stamp = (content: unknown) => {
    if (!Array.isArray(content)) return content;
    return content.map((part) => {
      if (part?.type !== "tool-result") return part;
      const record = calls.get(part.toolCallId);
      if (!record) return part;
      return {
        ...part,
        _durationMs: record.durationMs,
        _ok: record.ok,
        ...(record.approval ? { _approval: record.approval.id } : {}),
      };
    });
  };

  const stepEnd = (step: FinishedStep) => {
    if (closed || savedSteps.has(step.stepNumber)) return queue;
    savedSteps.add(step.stepNumber);
    const own = usageByModel.get(model()) ?? noTokens();
    usageByModel.set(model(), own);
    for (const total of [usage, own]) {
      total.inputTokens += step.usage?.inputTokens ?? 0;
      total.cachedInputTokens += step.usage?.inputTokenDetails?.cacheReadTokens ?? 0;
      total.outputTokens += step.usage?.outputTokens ?? 0;
    }
    const messages = step.response.messages.map((message) => {
      if (Array.isArray(message.content)) {
        for (const part of message.content) {
          if (part.type === "tool-call") savedCalls.add(part.toolCallId);
        }
      }
      const text = messageText(message as ModelMessage) || null;
      return { role: message.role, content: stamp(message.content), text };
    });
    if (messages.length) write(messages);
    return queue;
  };

  return {
    usage,
    usageByModel,
    // Text as it reaches the client, and the end of each step in the stream.
    text(delta: string) {
      streamed[reading] = (streamed[reading] ?? "") + delta;
    },
    stepRead() {
      reading += 1;
    },
    stepEnd,
    // The reply finished: save any step the callback has not delivered.
    async complete(steps: readonly FinishedStep[]) {
      steps.forEach(stepEnd);
      await settle();
    },
    // The reply was stopped or failed: save the unfinished step's text, and the
    // actions that ran in it, so finished work is never lost.
    async interrupt() {
      if (closed) return settle();
      closed = true;
      const partial = streamed
        .filter((_, step) => !savedSteps.has(step))
        .join("\n\n")
        .trim();
      const open = [...calls].filter(([id]) => !savedCalls.has(id));
      const content = [
        ...(partial ? [{ type: "text", text: partial }] : []),
        ...open.map(([id, call]) => ({
          type: "tool-call",
          toolCallId: id,
          toolName: call.name,
          input: call.input,
        })),
      ];
      const results = open.map(([id, call]) => ({
        type: "tool-result",
        toolCallId: id,
        toolName: call.name,
        output: { type: "text", value: call.result },
      }));
      const messages: NewMessage[] = content.length
        ? [{ role: "assistant", content, text: partial || null }]
        : [];
      if (results.length) messages.push({ role: "tool", content: stamp(results), text: null });
      if (messages.length) write(messages);
      await settle();
    },
  };
}
