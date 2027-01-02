import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/chat/conversations/[conversationId]/route";

const state = vi.hoisted(() => ({
  signedIn: true,
  owned: true,
  rows: [] as unknown[],
  turns: [] as unknown[],
  approvals: [] as unknown[],
}));

vi.mock("@/lib/ai/approvals", () => ({ listApprovals: async () => state.approvals }));
vi.mock("@/lib/ai/turn-store", () => ({
  expireStaleTurns: async () => {},
  listTurns: async () => state.turns,
}));

vi.mock("@/lib/auth-scope", () => ({
  getScopedSession: async () => (state.signedIn ? { user: { id: "u1" } } : null),
}));
vi.mock("@/lib/security/cipher", () => ({
  userCipher: async () => ({
    openJson: (_m: string, _f: string, _enc: unknown, plain: unknown) => plain,
    openText: (_m: string, _f: string, _enc: unknown, plain: unknown) => plain,
  }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    query: {
      conversations: {
        findFirst: async () => (state.owned ? { id: "c1", title: "Plan", titleEnc: null } : undefined),
      },
    },
    select: () => ({ from: () => ({ where: () => ({ orderBy: async () => state.rows }) }) }),
  },
}));

const load = (query = "") =>
  GET(new Request(`http://x/api/chat/conversations/c1${query}`), {
    params: Promise.resolve({ conversationId: "c1" }),
  });

const row = (id: string, role: string, content: unknown, text: string | null = null) => ({
  id,
  role,
  content,
  text,
});
const call = (id: string, toolName: string) => ({ type: "tool-call", toolCallId: id, toolName, input: {} });
const result = (id: string, type: string, value: string) => ({
  type: "tool-result",
  toolCallId: id,
  output: { type, value },
});

beforeEach(() => {
  state.signedIn = true;
  state.owned = true;
  state.rows = [];
  state.turns = [];
  state.approvals = [];
});

describe("GET /api/chat/conversations/[id]", () => {
  it("returns text and actions in the order they happened", async () => {
    state.rows = [
      row("m1", "assistant", [{ type: "text", text: "Looking." }, call("a", "list_sections")], "Looking."),
      row("m2", "tool", [result("a", "text", "none")]),
      row("m3", "assistant", [{ type: "text", text: "Done." }], "Done."),
    ];
    const [reply] = (await (await load()).json()).messages;
    expect(reply.text).toBe("Looking.\n\nDone.");
    expect(reply.parts).toEqual([
      { type: "text", text: "Looking." },
      { type: "tool", id: "a" },
      { type: "text", text: "Done." },
    ]);
  });

  it("gives cards that are not deletes only to a client that can show them", async () => {
    state.approvals = [{ id: "a1", title: "Add expense", action: "Add" }, { id: "a2", title: "Delete budget" }];
    const held = (id: string, _approval: string) => ({ ...result(id, "text", "Waiting"), _approval });
    state.rows = [
      row("m1", "assistant", [call("a", "add_transactions"), call("b", "delete_finance_item")]),
      row("m2", "tool", [held("a", "a1"), held("b", "a2")]),
    ];
    const cards = async (query?: string) =>
      (await (await load(query)).json()).messages[0].toolCalls.map((c: { approval?: { id: string } }) => c.approval?.id ?? null);
    expect(await cards()).toEqual([null, "a2"]);
    expect(await cards("?cards=all")).toEqual(["a1", "a2"]);
  });

  it("names the reply still being written", async () => {
    state.turns = [{ id: "t1", status: "running", errorCode: null, model: "openai/gpt-oss-120b" }];
    state.rows = [{ ...row("m1", "user", null, "one"), turnId: "t1" }];
    const body = await (await load()).json();
    expect(body.activeTurnId).toBe("t1");
    expect(body.messages[0]).toMatchObject({ status: "running" });
    expect(body.messages[0].unanswered).toBeUndefined();
  });

  it("says how each reply ended", async () => {
    const turn = (id: string, status: string, errorCode: string | null = null) => ({
      id,
      status,
      errorCode,
      model: "openai/gpt-oss-120b",
    });
    state.turns = [turn("t1", "failed", "rate_limit"), turn("t2", "stopped"), turn("t3", "done")];
    state.rows = [
      { ...row("m1", "user", null, "one"), turnId: "t1" },
      { ...row("m2", "assistant", [{ type: "text", text: "half" }], "half"), turnId: "t1" },
      { ...row("m3", "user", null, "two"), turnId: "t2" },
      { ...row("m4", "user", null, "three"), turnId: "t3" },
      { ...row("m5", "assistant", [{ type: "text", text: "ok" }], "ok"), turnId: "t3" },
    ];
    const { messages } = await (await load()).json();
    expect(messages.map((m: { status?: string }) => m.status ?? null)).toEqual([null, "failed", "stopped", null, null]);
    expect(messages[1].error).toContain("Groq rate-limited");
    expect(messages[2].unanswered).toBe(true);
  });

  it("returns messages and their actions in order, one bubble per turn", async () => {
    state.rows = [
      row("m1", "user", [{ type: "text", text: "make A" }], "make A"),
      row("m2", "assistant", [call("a", "create_task")]),
      row("m3", "tool", [result("a", "text", "Created")]),
      row("m4", "assistant", [call("b", "move_task")]),
      row("m5", "tool", [result("b", "error-text", "Nope")]),
      row("m6", "assistant", [{ type: "text", text: "Done" }], "Done"),
      row("m7", "user", [{ type: "text", text: "thanks" }], "thanks"),
    ];
    const body = await (await load()).json();
    expect(body.conversation).toEqual({ id: "c1", title: "Plan" });
    expect(body.messages.map((m: { role: string; text: string }) => [m.role, m.text])).toEqual([
      ["user", "make A"],
      ["assistant", "Done"],
      ["user", "thanks"],
    ]);
    expect(body.messages[1].toolCalls).toMatchObject([
      { id: "a", name: "create_task", state: "ok", result: "Created" },
      { id: "b", name: "move_task", state: "error", result: "Nope" },
    ]);
    expect(body.messages.map((m: { unanswered?: boolean }) => Boolean(m.unanswered))).toEqual([
      false,
      false,
      true,
    ]);
  });

  it("answers 401 when signed out and 404 for someone else's chat", async () => {
    state.signedIn = false;
    expect((await load()).status).toBe(401);
    state.signedIn = true;
    state.owned = false;
    expect((await load()).status).toBe(404);
  });
});
