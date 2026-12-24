import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: (a: unknown) => getSession(a) } } }));

// db.select().from().where().orderBy().limit() resolves to rows().
const { rows, chain } = vi.hoisted(() => {
  const rows = vi.fn();
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "from", "where", "orderBy"]) chain[name] = () => chain;
  chain.limit = () => Promise.resolve(rows());
  return { rows, chain };
});
vi.mock("@/lib/db", () => ({ db: chain }));
vi.mock("@/lib/security/cipher", () => ({
  userCipher: async () => ({ openText: (_a: string, _b: string, _enc: unknown, plain: string) => plain }),
}));

import { GET as listConversations } from "@/app/api/chat/conversations/route";
import { POST as sendMessage } from "@/app/api/chat/route";
import { GET as chatStatus } from "@/app/api/chat/status/route";

const USER = { user: { id: "u1", email: "a@b.c", name: "A", image: null } };
const bearer = { headers: { authorization: "Bearer app-token" } };

beforeEach(() => {
  getSession.mockReset();
  rows.mockReset();
  rows.mockReturnValue([{ id: "c1", title: "Hello", titleEnc: null, updatedAt: new Date(0) }]);
});

describe("chat on the app token (AND-TAPI-07)", () => {
  it("serves /api/chat/status to a bearer token", async () => {
    getSession.mockResolvedValue(USER);
    const res = await chatStatus(new Request("http://x/api/chat/status", bearer));
    expect(res.status).toBe(200);
    expect(getSession.mock.calls[0][0].headers.get("authorization")).toBe("Bearer app-token");
  });

  it("reports each provider's key as yes/no, keeping the older fields", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-secret");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_MODEL", "");
    getSession.mockResolvedValue(USER);
    const res = await chatStatus(new Request("http://x/api/chat/status", bearer));
    expect(await res.json()).toEqual({
      configured: true,
      defaultModel: "openai/gpt-oss-120b",
      providers: { groq: true, gemini: false },
    });
    vi.unstubAllEnvs();
  });

  // The db mock has no insert, so reaching a write would throw instead of 503.
  it("refuses a Gemini model without its key before saving anything", async () => {
    vi.stubEnv("GROQ_API_KEY", "groq-secret");
    vi.stubEnv("GEMINI_API_KEY", "");
    getSession.mockResolvedValue(USER);
    const res = await sendMessage(
      new Request("http://x/api/chat", {
        method: "POST",
        ...bearer,
        body: JSON.stringify({ message: "hi", model: "gemini-4-hydrogen" }),
      }),
    );
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("GEMINI_API_KEY");
    vi.unstubAllEnvs();
  });

  it("lists conversations for a bearer token, unchanged shape", async () => {
    getSession.mockResolvedValue(USER);
    const res = await listConversations(new Request("http://x/api/chat/conversations", bearer));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.conversations[0]).toMatchObject({ id: "c1", title: "Hello" });
  });

  it("answers 401 without a valid token", async () => {
    getSession.mockResolvedValue(null);
    expect((await chatStatus(new Request("http://x/api/chat/status"))).status).toBe(401);
    expect((await listConversations(new Request("http://x/api/chat/conversations"))).status).toBe(401);
  });

  // The streaming and per-conversation routes need a model and a database, so
  // pin the part that matters here: each authenticates from the request's own
  // headers (cookie or bearer), never from next/headers or a cookie helper.
  it.each([
    "app/api/chat/route.ts",
    "app/api/chat/conversations/[conversationId]/route.ts",
  ])("%s authenticates from req.headers", (file) => {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    expect(source).toContain("getScopedSession(req.headers)");
    expect(source).not.toMatch(/next\/headers|cookies\(\)|getCurrentUser/);
  });
});
