import { APICallError } from "@ai-sdk/provider";
import { streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resilientModel, retryAfterSeconds } from "@/lib/ai/resilient-model";

const failure = (statusCode: number, headers: Record<string, string> = {}, message = "busy") =>
  new APICallError({
    message,
    statusCode,
    url: "test://model",
    requestBodyValues: {},
    responseHeaders: headers,
    isRetryable: statusCode === 429 || statusCode >= 500,
  });

const answer = (text: string) => ({
  stream: new ReadableStream({
    start(controller) {
      controller.enqueue({ type: "stream-start", warnings: [] });
      controller.enqueue({ type: "text-start", id: "t" });
      controller.enqueue({ type: "text-delta", id: "t", delta: text });
      controller.enqueue({ type: "text-end", id: "t" });
      controller.enqueue({
        type: "finish",
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 1, text: 1, reasoning: undefined },
        },
      });
      controller.close();
    },
  }),
});

// A model that fails with each error in turn, then answers.
function model(text: string, errors: unknown[] = []) {
  return new MockLanguageModelV4({
    doStream: async () => {
      const error = errors.shift();
      if (error) throw error;
      return answer(text) as never;
    },
  });
}

async function run(subject: ReturnType<typeof resilientModel>, signal?: AbortSignal) {
  let error: unknown;
  const result = streamText({
    model: subject,
    prompt: "hi",
    maxRetries: 0,
    abortSignal: signal,
    onError: (event) => void (error = event.error),
  });
  const reading = (async () => {
    let text = "";
    for await (const delta of result.textStream) text += delta;
    return text;
  })();
  await vi.runAllTimersAsync();
  return { text: await reading, error };
}

const events = () => {
  const seen: (number | string)[] = [];
  return {
    seen,
    onWaiting: (seconds: number) => void seen.push(seconds),
    onSwitch: (id: string) => void seen.push(id),
  };
};

const spare = (subject = model("from the backup")) => ({ id: "backup", model: subject });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("a busy AI", () => {
  it("is waited for, for as long as it asks", async () => {
    const { seen, ...on } = events();
    const primary = model("hello", [failure(429, { "retry-after": "20" })]);
    const result = await run(resilientModel(primary, { backup: null, ...on }));
    expect(result.text).toBe("hello");
    expect(seen).toEqual([20]);
  });

  it("is given up on when the wait is too long", async () => {
    const { seen, ...on } = events();
    const limit = failure(429, { "retry-after": "600" });
    const result = await run(resilientModel(model("hello", [limit]), { backup: null, ...on }));
    expect(result.error).toBe(limit);
    expect(seen).toEqual([]);
  });

  it("hands over to the backup when the wait would be long", async () => {
    const { seen, ...on } = events();
    const primary = model("hello", [failure(429, { "retry-after": "600" })]);
    const result = await run(resilientModel(primary, { backup: spare(), ...on }));
    expect(result.text).toBe("from the backup");
    expect(seen).toEqual(["backup"]);
  });

  it("hands over after one wait that did not help", async () => {
    const { seen, ...on } = events();
    const primary = model("hello", [failure(503), failure(503)]);
    const result = await run(resilientModel(primary, { backup: spare(), ...on }));
    expect(result.text).toBe("from the backup");
    expect(seen).toEqual([2, "backup"]);
  });

  it("returns to waiting when the backup is broken", async () => {
    const { seen, ...on } = events();
    const primary = model("hello", [failure(429, { "retry-after": "40" })]);
    const broken = spare(model("never", [failure(401)]));
    const tried: (string | null)[] = [];
    const onTry = (id: string | null) => void tried.push(id);
    const result = await run(resilientModel(primary, { backup: broken, ...on, onTry }));
    expect(result.text).toBe("hello");
    // The backup never answered, so the reply must not say it did.
    expect(seen).toEqual([]);
    expect(tried).toEqual([null, "backup", null]);
  });

  it("does not retry what waiting cannot fix", async () => {
    const { seen, ...on } = events();
    const result = await run(resilientModel(model("hello", [failure(400)]), { backup: spare(), ...on }));
    expect(result.error).toBeDefined();
    expect(seen).toEqual([]);
  });

  it("stops waiting on Stop", async () => {
    const abort = new AbortController();
    const primary = model("hello", [failure(429, { "retry-after": "20" })]);
    const subject = resilientModel(primary, {
      backup: null,
      onSwitch: () => {},
      onWaiting: () => abort.abort(),
    });
    expect((await run(subject, abort.signal)).text).toBe("");
  });

  it("reads the wait from what the provider says", () => {
    const say = (message: string) => retryAfterSeconds(failure(429, {}, message));
    expect(say("Please try again in 7.66s.")).toBe(8);
    expect(say("Please try again in 7m12.5s.")).toBe(433);
    expect(say('{"retryDelay": "37s"}')).toBe(37);
    expect(say("slow down")).toBeNull();
  });
});
