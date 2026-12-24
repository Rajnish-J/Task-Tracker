import { stepCountIs, streamText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getChatModel } from "@/lib/ai/client";
import { createToolRuntime } from "@/lib/ai/tool-set";

vi.mock("@/lib/ai/tools", () => ({
  CHAT_TOOLS: [
    {
      name: "create_task",
      description: "Create a task",
      input_schema: { type: "object", properties: { title: { type: "string" } } },
    },
  ],
  executeTool: vi.fn(async () => ({ content: "Created", isError: false })),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const run = (content: string) => {
  const runtime = createToolRuntime("user");
  const errors: unknown[] = [];
  const result = streamText({
    model: getChatModel(),
    messages: [{ role: "user", content }],
    tools: runtime.tools,
    stopWhen: stepCountIs(4),
    onError: ({ error }) => void errors.push(error),
  });
  return { runtime, errors, result };
};

const read = async (result: ReturnType<typeof streamText>) => {
  const parts = [];
  for await (const part of result.fullStream) parts.push(part);
  return parts;
};

describe("scripted AI", () => {
  it("creates a task, then fails on the next step, with no network", async () => {
    vi.stubEnv("CHAT_SCRIPTED_AI", "1");
    vi.stubEnv("VERCEL", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    const { runtime, errors, result } = run(
      'go [script] [{"tool":"create_task","input":{"title":"A"}},{"error":429}]',
    );
    const parts = await read(result);

    expect(runtime.didMutate()).toBe(true);
    expect(parts.some((part) => part.type === "error")).toBe(true);
    expect(errors[0]).toMatchObject({ statusCode: 429 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("loses the connection after the text it had", async () => {
    vi.stubEnv("CHAT_SCRIPTED_AI", "1");
    vi.stubEnv("VERCEL", "");
    const { result } = run('[script] [{"text":"half","error":"drop"}]');
    const seen: string[] = [];
    try {
      for await (const part of result.fullStream) seen.push(part.type);
    } catch {
      seen.push("error");
    }
    expect(seen).toContain("text-delta");
    expect(seen).toContain("error");
  });

  it("repeats the user messages when there is no script", async () => {
    vi.stubEnv("CHAT_SCRIPTED_AI", "1");
    vi.stubEnv("VERCEL", "");
    expect(await run("hello").result.text).toBe("Scripted reply. I received: hello");
  });

  it("is refused on a Vercel deployment", () => {
    vi.stubEnv("CHAT_SCRIPTED_AI", "1");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("GROQ_MODEL", "");
    expect((getChatModel() as { provider: string }).provider).toMatch(/groq/);
  });
});
