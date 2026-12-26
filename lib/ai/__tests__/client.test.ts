import { APICallError } from "@ai-sdk/provider";
import { RetryError } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  chatProviderOptions,
  getChatModel,
  isChatConfigured,
  providerForModel,
  resolveModelId,
} from "@/lib/ai/client";
import { DEFAULT_MODEL_ID, MODEL_CATALOG, formatContextWindow } from "@/lib/ai/model-catalog";
import { describeStreamError } from "@/lib/ai/stream-error";

const GEMINI = "gemini-4-hydrogen";

beforeEach(() => {
  vi.stubEnv("GROQ_API_KEY", "groq-test");
  vi.stubEnv("GEMINI_API_KEY", "gemini-test");
  vi.stubEnv("GROQ_MODEL", "");
});
afterEach(() => vi.unstubAllEnvs());

const built = (id?: string) => getChatModel(id) as { provider: string; modelId: string };

describe("chat model selection", () => {
  it("keeps Groq as the default, including for unknown ids", () => {
    expect(resolveModelId()).toBe(DEFAULT_MODEL_ID);
    expect(resolveModelId("gemini-4-carbon")).toBe(DEFAULT_MODEL_ID);
    expect(built().provider).toMatch(/groq/);
  });

  it("sends an uncatalogued GROQ_MODEL to Groq", () => {
    vi.stubEnv("GROQ_MODEL", "qwen/some-new-model");
    expect(built()).toMatchObject({ modelId: "qwen/some-new-model", provider: expect.stringMatching(/groq/) });
  });

  it("builds every catalog model with its own provider", () => {
    for (const { id, provider } of MODEL_CATALOG) {
      expect(providerForModel(id)).toBe(provider);
      expect(built(id).modelId).toBe(id);
      expect(built(id).provider).toMatch(provider === "gemini" ? /google/ : /groq/);
    }
  });

  it("needs only the chosen provider's key", () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect([isChatConfigured("groq"), isChatConfigured("gemini")]).toEqual([true, false]);
    vi.stubEnv("GEMINI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "");
    expect([isChatConfigured("groq"), isChatConfigured("gemini")]).toEqual([false, true]);
  });

  it("adds request options for Gemini only", () => {
    expect(chatProviderOptions(DEFAULT_MODEL_ID)).toBeUndefined();
    expect(chatProviderOptions(GEMINI)).toEqual({ google: { thinkingConfig: { thinkingLevel: "low" } } });
  });
});

describe("model catalog", () => {
  it("has unique ids, and a data-use notice on every free-tier model", () => {
    expect(new Set(MODEL_CATALOG.map((m) => m.id)).size).toBe(MODEL_CATALOG.length);
    for (const m of MODEL_CATALOG.filter((m) => m.freeTier)) expect(m.notice).toBeTruthy();
  });

  it("formats context sizes", () => {
    expect(formatContextWindow(131_072)).toBe("128K context");
    expect(formatContextWindow(1_048_576)).toBe("1M context");
  });
});

describe("describeStreamError", () => {
  const api = (statusCode: number, message = "x") =>
    new APICallError({ message, statusCode, url: "http://x", requestBodyValues: {} });

  it("names the provider whose key failed", () => {
    expect(describeStreamError(api(401), "groq")).toContain("GROQ_API_KEY");
    expect(describeStreamError(api(403), "gemini")).toContain("GEMINI_API_KEY");
    expect(describeStreamError(api(400, "API key not valid."), "gemini")).toContain("GEMINI_API_KEY");
    expect(describeStreamError(api(400, "Bad schema"), "gemini")).toContain("(400)");
  });

  it("explains limits and overload, also when wrapped by retries", () => {
    const wrapped = (e: Error) => new RetryError({ message: "x", reason: "maxRetriesExceeded", errors: [e] });
    expect(describeStreamError(wrapped(api(429)), "groq")).toContain("Groq rate-limited");
    expect(describeStreamError(wrapped(api(429)), "gemini")).toContain("free-tier limit");
    expect(describeStreamError(wrapped(api(503)), "gemini")).toContain("overloaded");
    expect(describeStreamError(api(503), "groq")).toContain("(503)");
  });
});
