import type { ModelMessage } from "ai";

import { messageText } from "@/lib/ai/history";
import type { ToolCallRecord } from "@/lib/ai/tool-set";

// Saves a reply as it happens (CHAT-TURN-02): each step when it ends, and, when
// the reply is cut short, whatever the unfinished step had produced.

export type SaveMessage = (role: string, content: unknown, text: string | null) => Promise<unknown>;

type FinishedStep = {
  stepNumber: number;
  response: { messages: readonly { role: string; content: ModelMessage["content"] }[] };
  usage?: { inputTokens?: number; outputTokens?: number };
};

export function createTurnRecorder(save: SaveMessage, calls: ReadonlyMap<string, ToolCallRecord>) {
  const savedSteps = new Set<number>();
  const savedCalls = new Set<string>();
  // Streamed text by step, for the steps that never finish.
  const streamed: string[] = [];
  const usage = { inputTokens: 0, outputTokens: 0 };
  let reading = 0;
  let closed = false;
  // One write at a time, so the messages keep their order.
  let queue = Promise.resolve();
  let failure: unknown;

  const write = (role: string, content: unknown, text: string | null) => {
    queue = queue
      .then(async () => void (await save(role, content, text)))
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
    usage.inputTokens += step.usage?.inputTokens ?? 0;
    usage.outputTokens += step.usage?.outputTokens ?? 0;
    for (const message of step.response.messages) {
      if (Array.isArray(message.content)) {
        for (const part of message.content) {
          if (part.type === "tool-call") savedCalls.add(part.toolCallId);
        }
      }
      write(message.role, stamp(message.content), messageText(message as ModelMessage) || null);
    }
    return queue;
  };

  return {
    usage,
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
      if (content.length) write("assistant", content, partial || null);
      if (open.length) {
        write(
          "tool",
          stamp(
            open.map(([id, call]) => ({
              type: "tool-result",
              toolCallId: id,
              toolName: call.name,
              output: { type: "text", value: call.result },
            })),
          ),
          null,
        );
      }
      await settle();
    },
  };
}
