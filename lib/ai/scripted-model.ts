import { APICallError } from "@ai-sdk/provider";
import type { LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { z } from "zod";

import { UNFINISHED_NOTE_MARK } from "@/lib/ai/history";

// A test-only stand-in for the AI provider (CHAT-TEST-01). It follows the script
// written into the user's message, so browser tests get the same reply every
// time and never touch the network. See lib/ai/scripted-model.md.

// Refused on any Vercel deployment whatever the variables say. Keyed on VERCEL
// rather than NODE_ENV because the browser tests run a production build.
export function isScriptedAiEnabled() {
  return process.env.CHAT_SCRIPTED_AI === "1" && !process.env.VERCEL;
}

export const SCRIPT_MARKER = "[script]";

const stepSchema = z
  .object({
    delayMs: z.number().int().min(0).max(60_000),
    text: z.string(),
    tool: z.string(),
    input: z.record(z.string(), z.unknown()),
    error: z.union([z.literal(429), z.literal(400), z.literal("drop")]),
    // A passing limit: the step fails this many times, asking for this many
    // seconds, and then goes ahead. `on` limits it to one model.
    retryAfter: z.number().int().min(1),
    times: z.number().int().min(1),
    on: z.string(),
    // With `on`: every other model refuses the step with this error.
    elsewhere: z.literal(400),
  })
  .partial()
  .strict();

export type ScriptStep = z.infer<typeof stepSchema>;

type Model = InstanceType<typeof MockLanguageModelV4>;
type CallOptions = Parameters<Model["doStream"]>[0];
type StreamPart = Awaited<ReturnType<Model["doStream"]>>["stream"] extends ReadableStream<infer P>
  ? P
  : never;

function userTexts(prompt: CallOptions["prompt"]): string[] {
  return prompt.flatMap((message) =>
    message.role === "user"
      ? [
          message.content
            .map((part) => (part.type === "text" && !part.text.startsWith("<context>") ? part.text : ""))
            .join(""),
        ]
      : [],
  );
}

// The script is the JSON after the marker in the newest user message. Each tool
// result since that message means one step has already run.
export function nextStep(prompt: CallOptions["prompt"]): ScriptStep {
  const users = userTexts(prompt);
  const latest = users.at(-1) ?? "";
  const done = prompt
    .slice(prompt.findLastIndex((message) => message.role === "user") + 1)
    .filter((message) => message.role === "tool").length;

  const at = latest.indexOf(SCRIPT_MARKER);
  if (at === -1) {
    // No script: repeat every user message the model was given, so a test can
    // see exactly which history reached the provider.
    const held = JSON.stringify(prompt).includes(UNFINISHED_NOTE_MARK) ? " [told not to continue]" : "";
    return { text: `Scripted reply. I received: ${users.join(" | ")}${held}` };
  }
  const steps = z.array(stepSchema).parse(JSON.parse(latest.slice(at + SCRIPT_MARKER.length)));
  return steps[done] ?? { text: "Script finished." };
}

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

export function createScriptedModel(modelId: string): LanguageModel {
  const failures = new Map<string, number>();
  return new MockLanguageModelV4({
    provider: "scripted",
    modelId,
    doStream: async ({ prompt, abortSignal }) => {
      const step = nextStep(prompt);
      if (step.delayMs) await wait(step.delayMs, abortSignal);

      const key = JSON.stringify(step);
      const failed = failures.get(key) ?? 0;
      if (step.elsewhere && step.on !== modelId) {
        throw new APICallError({
          message: `Scripted ${step.elsewhere}`,
          statusCode: step.elsewhere,
          url: "scripted://provider",
          requestBodyValues: {},
          isRetryable: false,
        });
      }
      const failing = (!step.on || step.on === modelId) && (!step.times || failed < step.times);
      if ((step.error === 429 || step.error === 400) && failing) {
        failures.set(key, failed + 1);
        throw new APICallError({
          message: `Scripted ${step.error}`,
          statusCode: step.error,
          url: "scripted://provider",
          requestBodyValues: {},
          // Retried only when the script names a wait: otherwise a test wants
          // the failure, once and at once.
          isRetryable: Boolean(step.retryAfter),
          responseHeaders: step.retryAfter ? { "retry-after": String(step.retryAfter) } : undefined,
        });
      }

      const parts: StreamPart[] = [{ type: "stream-start", warnings: [] }];
      if (step.text) {
        parts.push(
          { type: "text-start", id: "text" },
          { type: "text-delta", id: "text", delta: step.text },
          { type: "text-end", id: "text" },
        );
      }
      if (step.tool) {
        parts.push({
          type: "tool-call",
          toolCallId: `scripted-${crypto.randomUUID()}`,
          toolName: step.tool,
          input: JSON.stringify(step.input ?? {}),
        });
      }
      parts.push({
        type: "finish",
        usage,
        finishReason: { unified: step.tool ? "tool-calls" : "stop", raw: undefined },
      });

      const dropped = step.error === "drop";
      return {
        stream: new ReadableStream<StreamPart>({
          pull(controller) {
            const part = parts.shift();
            // A dropped connection delivers what it had, then fails.
            if (dropped && (!part || part.type === "finish")) {
              controller.error(new Error("Scripted dropped connection"));
              return;
            }
            if (part) controller.enqueue(part);
            else controller.close();
          },
        }),
      };
    },
  });
}
