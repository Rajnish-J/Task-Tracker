import { beforeEach, describe, expect, it, vi } from "vitest";

import { createApproval, decideApproval, describeChange } from "@/lib/ai/approvals";
import { executeTool } from "@/lib/ai/tools";

// What a waiting change stores, and what the answer to it runs (CHAT-TRACK-04).

const state = vi.hoisted(() => ({ row: {} as Record<string, unknown>, claimed: true }));

vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/db", () => ({
  db: {
    insert: () => ({
      values: (values: object) => ({
        returning: async () => {
          state.row = { id: "a1", status: "pending", ...values };
          return [state.row];
        },
      }),
    }),
    update: () => ({
      set: (values: object) => {
        const where = () => {
          const rows = state.claimed ? [Object.assign(state.row, values)] : [];
          return Object.assign(Promise.resolve(rows), { returning: async () => rows });
        };
        return { where };
      },
    }),
  },
}));
vi.mock("@/lib/ai/tools", () => ({ executeTool: vi.fn() }));
vi.mock("@/lib/ai/tools/finance", () => ({
  FINANCE_CHANGE_TOOLS: ["add_transactions"],
  financeChange: vi.fn(async (_name: string, input: { amount: number }) => {
    if (input.amount <= 0) throw new Error("nope");
    return { title: "Add expense", detail: "₹200", run: vi.fn() };
  }),
}));
// Stands in for encryption: what it returns cannot be read as the value.
vi.mock("@/lib/security/cipher", () => {
  const seal = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64");
  const open = (sealed: string | null, plain: unknown) =>
    sealed ? JSON.parse(Buffer.from(sealed, "base64").toString()) : plain;
  return {
    userCipher: async () => ({
      text: (_t: string, _c: string, value: unknown) => seal(value),
      json: (_t: string, _c: string, value: unknown) => seal(value),
      openText: (_t: string, _c: string, sealed: string | null, plain: unknown) => open(sealed, plain),
      openJson: (_t: string, _c: string, sealed: string | null, plain: unknown) => open(sealed, plain),
    }),
  };
});

const execute = vi.mocked(executeTool);
const args = { transactions: [{ kind: "expense", amount: 200, description: "Doctor" }] };
const about = { title: "Add expense", detail: "₹200 · Health · HDFC\n“Doctor”" };
const add = () => createApproval("u", "c1", "add_transactions", args, about, "Asia/Kolkata");
type Row = Parameters<typeof decideApproval>[1];

beforeEach(() => {
  state.claimed = true;
  execute.mockReset().mockResolvedValue({ content: "{}" });
});

describe("a finance change that waits", () => {
  it("is stored with nothing readable, and shown in full", async () => {
    const view = await add();
    expect(view).toMatchObject({ ...about, action: "Add", status: "pending" });
    expect(JSON.stringify(state.row)).not.toMatch(/200|Doctor|HDFC|expense/);
  });

  it("runs exactly what was asked, on the user's own day", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T20:30:00Z"), toFake: ["Date"] });
    await add();
    const outcome = await decideApproval("u", state.row as Row, "approve");
    vi.useRealTimers();
    // 2 a.m. on the 2nd in India, still the 1st in UTC.
    expect(execute).toHaveBeenCalledWith("add_transactions", args, "u", "2027-01-02", "Asia/Kolkata");
    expect(outcome).toMatchObject({ text: "Added expense.", changed: true });
  });

  it("keeps the day on its card when answered after midnight", async () => {
    // 23:55 on the 2nd in India, then 00:03 on the 3rd.
    vi.useFakeTimers({ now: new Date("2027-01-02T18:25:00Z"), toFake: ["Date"] });
    await add();
    vi.setSystemTime(new Date("2027-01-02T18:33:00Z"));
    await decideApproval("u", state.row as Row, "approve");
    vi.useRealTimers();
    expect(execute).toHaveBeenCalledWith("add_transactions", args, "u", "2027-01-02", "Asia/Kolkata");
  });

  it("does nothing when cancelled, or already answered", async () => {
    await add();
    expect(await decideApproval("u", state.row as Row, "cancel")).toMatchObject({
      text: "Cancelled. Nothing was changed.",
      changed: false,
    });
    state.claimed = false;
    expect(await decideApproval("u", state.row as Row, "approve")).toBeNull();
    expect(execute).not.toHaveBeenCalled();
  });

  it("says so when only part of it worked", async () => {
    execute.mockResolvedValue({ content: "Only the first 1 of 2 were added.", isError: true, changed: true });
    await add();
    expect(await decideApproval("u", state.row as Row, "approve")).toMatchObject({
      approval: { status: "failed" },
      text: "Could not add expense: Only the first 1 of 2 were added.",
      changed: true,
    });
  });
});

it("keeps a task delete as it was", async () => {
  await createApproval("u", "c1", "delete_project", { projectId: "p1" }, { title: "Delete project “X”", detail: "3 columns" });
  expect(state.row).toMatchObject({ args: { projectId: "p1" }, argsEnc: null });
  const outcome = await decideApproval("u", state.row as Row, "approve");
  expect(outcome?.text).toBe("Deleted the project “X”.");
  expect(outcome?.approval.action).toBeUndefined();
});

it("makes no card for a change that cannot work, and none for other tools", async () => {
  const context = { uid: "u", today: "2027-01-02", timeZone: null };
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await describeChange("add_transactions", { amount: 0 }, context)).toMatchObject({ error: { isError: true } });
  expect(await describeChange("add_transactions", { amount: 1 }, context)).toMatchObject({ about: { title: "Add expense" } });
  expect(await describeChange("save_water", {}, context)).toBeNull();
  quiet.mockRestore();
});
