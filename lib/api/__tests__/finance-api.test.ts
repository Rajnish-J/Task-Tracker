import { beforeEach, describe, expect, it, vi } from "vitest";

// AND-FAPI-08. The finance API's guarantees live in the routes (who is the
// user? what does a bad body or cursor answer?), the mutation cores (does the
// row belong to the user?) and the undo tokens (bound to the user, short-lived).
// The cores need a database, so they are stubbed to answer the way they do for
// a row that isn't the caller's: "not_found". These tests pin down that the
// routes pass the *session's* user, map the answers to the right status and
// never let a body or query choose another user.
const getSession = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: (a: unknown) => getSession(a) } } }));
vi.mock("@/lib/db", () => ({ db: { query: {} } }));

const core = vi.hoisted(() => {
  const gone = (what: string) => async () => {
    const { FinanceValidationError } = await import("@/lib/finance/errors");
    throw new FinanceValidationError("not_found", `That ${what} no longer exists.`);
  };
  return {
    updateTransactionCore: vi.fn(gone("transaction")),
    deleteTransactionsCore: vi.fn(gone("transaction")),
    updateAccountCore: vi.fn(gone("account")),
    deleteAccountCore: vi.fn(gone("account")),
    archiveAccountCore: vi.fn(gone("account")),
    moveAccountTransactionsCore: vi.fn(gone("account")),
    deleteRuleCore: vi.fn(gone("rule")),
    createTransactionCore: vi.fn(async () => ({ id: "t1" })),
    restoreTransactionsCore: vi.fn(async () => ({ restored: 1, skipped: 0 })),
    completeFinanceSetupCore: vi.fn(async () => ({ mode: "fresh", alreadyDone: true })),
    deleteAllFinanceDataCore: vi.fn(async () => ({ transactions: 0, accounts: 0, categories: 0 })),
  };
});
vi.mock("@/lib/finance/mutations", async (importOriginal) => ({ ...(await importOriginal<object>()), ...core }));

const importer = vi.hoisted(() => ({
  previewImport: vi.fn(async () => ({ fileHash: "h" })),
  commitImport: vi.fn(async () => ({ batchId: "b1" })),
}));
vi.mock("@/lib/finance/import/service", () => importer);

const queries = vi.hoisted(() => ({
  getTransactionsForUser: vi.fn(async () => ({ rows: [], nextCursor: null })),
  getTransactionTotalsForUser: vi.fn(async () => ({ incomeMinor: 0, expenseMinor: 0 })),
}));
vi.mock("@/lib/finance/transaction-queries", async (importOriginal) => ({ ...(await importOriginal<object>()), ...queries }));

import { DELETE as deleteAccount, PATCH as patchAccount } from "@/app/api/v1/finance/accounts/[id]/route";
import { POST as moveAccount } from "@/app/api/v1/finance/accounts/[id]/move/route";
import { DELETE as deleteData } from "@/app/api/v1/finance/data/route";
import { POST as commitImportRoute } from "@/app/api/v1/finance/import/commit/route";
import { POST as previewImportRoute } from "@/app/api/v1/finance/import/preview/route";
import { DELETE as deleteRule } from "@/app/api/v1/finance/recurring/[id]/route";
import { POST as setup } from "@/app/api/v1/finance/setup/route";
import { DELETE as deleteTransaction, PATCH as patchTransaction } from "@/app/api/v1/finance/transactions/[id]/route";
import { POST as restore } from "@/app/api/v1/finance/transactions/restore/route";
import { GET as listTransactions, POST as addTransaction } from "@/app/api/v1/finance/transactions/route";
import { createFinanceUndoToken, FINANCE_UNDO_TTL_MS } from "@/lib/finance/undo-token";
import { undoSecret } from "@/lib/health/undo-token";

type Handler = (r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>;

const USER = { user: { id: "u1", email: "a@b.c", name: "A", image: null } };
// A well-formed id (lowercase letters and digits) that isn't this user's.
const FOREIGN = "cm8foreignrow0001";

function call(handler: Handler, method: string, path: string, opts: { id?: string; body?: unknown; form?: FormData } = {}) {
  return handler(
    new Request(`http://x/api/v1/finance/${path}`, {
      method,
      headers: opts.form ? {} : { "content-type": "application/json" },
      body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    }),
    { params: Promise.resolve<Record<string, string>>(opts.id ? { id: opts.id } : {}) },
  );
}

const expense = { kind: "expense", amount: "100", occurredOn: "2026-01-10", accountId: FOREIGN, categoryId: FOREIGN };

beforeEach(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret-test-secret-test-secret";
  getSession.mockReset();
  getSession.mockResolvedValue(USER);
  for (const fn of [...Object.values(core), ...Object.values(importer), ...Object.values(queries)]) fn.mockClear();
});

describe("no session", () => {
  const routes: [string, Handler, string, string][] = [
    ["list transactions", listTransactions, "GET", "transactions"],
    ["add transaction", addTransaction, "POST", "transactions"],
    ["setup", setup, "POST", "setup"],
    ["delete all data", deleteData, "DELETE", "data"],
    ["restore", restore, "POST", "transactions/restore"],
  ];
  it.each(routes)("%s answers 401", async (_name, handler, method, path) => {
    getSession.mockResolvedValue(null);
    const res = await call(handler, method, path, { body: method === "GET" ? undefined : {} });
    expect(res.status).toBe(401);
    expect(Object.values(core).every((fn) => fn.mock.calls.length === 0)).toBe(true);
  });
});

describe("another user's ids answer not found", () => {
  it.each([
    ["transaction edit", () => call(patchTransaction, "PATCH", "transactions/x", { id: FOREIGN, body: expense })],
    ["transaction delete", () => call(deleteTransaction, "DELETE", "transactions/x", { id: FOREIGN })],
    ["account edit", () => call(patchAccount, "PATCH", "accounts/x", { id: FOREIGN, body: { name: "Cash", type: "cash" } })],
    ["account delete", () => call(deleteAccount, "DELETE", "accounts/x", { id: FOREIGN })],
    ["account move", () => call(moveAccount, "POST", "accounts/x/move", { id: FOREIGN, body: { toId: "cm8otheraccount01" } })],
    ["rule delete", () => call(deleteRule, "DELETE", "recurring/x", { id: FOREIGN })],
  ])("%s", async (_name, run) => {
    const res = await run();
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("not_found");
  });

  it("asks the core as the session's user, never one the body names", async () => {
    await call(deleteTransaction, "DELETE", "transactions/x", { id: FOREIGN, body: { userId: "someone-else" } });
    expect(core.deleteTransactionsCore).toHaveBeenCalledWith("u1", [FOREIGN]);
  });

  it("the id in the path wins over one in the body", async () => {
    await call(patchAccount, "PATCH", "accounts/x", { id: FOREIGN, body: { id: "cm8bodyaccount001", name: "Cash", type: "cash" } });
    expect(core.updateAccountCore).toHaveBeenCalledWith("u1", expect.objectContaining({ id: FOREIGN }));
  });

  it("a malformed id is a 400, not a 500", async () => {
    const res = await call(deleteAccount, "DELETE", "accounts/x", { id: "not a valid id!" });
    expect(res.status).toBe(400);
  });
});

describe("kind rules", () => {
  it("a transfer needs a destination account", async () => {
    const res = await call(addTransaction, "POST", "transactions", {
      body: { kind: "transfer", amount: "50", occurredOn: "2026-01-10", accountId: FOREIGN },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("invalid");
    expect(core.createTransactionCore).not.toHaveBeenCalled();
  });

  it("an expense needs a category", async () => {
    const res = await call(addTransaction, "POST", "transactions", {
      body: { kind: "expense", amount: "50", occurredOn: "2026-01-10", accountId: FOREIGN },
    });
    expect(res.status).toBe(400);
    expect(Object.keys((await res.json()).fieldErrors).length).toBeGreaterThan(0);
  });

  it("a bad amount is a field error", async () => {
    const res = await call(addTransaction, "POST", "transactions", { body: { ...expense, amount: "abc" } });
    expect(res.status).toBe(400);
    expect((await res.json()).fieldErrors).toHaveProperty("amount");
  });

  it("a valid expense is created for the session's user", async () => {
    const res = await call(addTransaction, "POST", "transactions", { body: expense });
    expect(res.status).toBe(200);
    expect(core.createTransactionCore).toHaveBeenCalledWith("u1", expect.objectContaining({ kind: "expense" }));
  });

  it("deleting all data needs DELETE typed", async () => {
    expect((await call(deleteData, "DELETE", "data", { body: { confirmation: "yes" } })).status).toBe(400);
    expect(core.deleteAllFinanceDataCore).not.toHaveBeenCalled();
    expect((await call(deleteData, "DELETE", "data", { body: { confirmation: "DELETE" } })).status).toBe(200);
    expect(core.deleteAllFinanceDataCore).toHaveBeenCalledWith("u1");
  });
});

describe("paging", () => {
  it("passes the filters and the session's user to the query", async () => {
    await call(listTransactions, "GET", "transactions?month=2026-01&kind=expense&q=tea");
    const [, userId, filters, cursor] = queries.getTransactionsForUser.mock.calls[0] as unknown as [unknown, string, Record<string, unknown>, unknown];
    expect(userId).toBe("u1");
    expect(filters).toMatchObject({ month: "2026-01", kinds: ["expense"], q: "tea" });
    expect(cursor).toBeNull();
    expect(queries.getTransactionTotalsForUser).toHaveBeenCalledTimes(1);
  });

  it("a later page skips the totals", async () => {
    const cursor = Buffer.from(JSON.stringify({ on: "2026-01-05", at: null, created: "2026-01-05T00:00:00.000Z", id: "x1" })).toString("base64url");
    await call(listTransactions, "GET", `transactions?cursor=${cursor}`);
    expect(queries.getTransactionTotalsForUser).not.toHaveBeenCalled();
  });

  it("a garbled cursor is a 400", async () => {
    const res = await call(listTransactions, "GET", "transactions?cursor=%%%");
    expect(res.status).toBe(400);
    expect(queries.getTransactionsForUser).not.toHaveBeenCalled();
  });
});

describe("undo", () => {
  const rows = [
    {
      id: "t1",
      kind: "expense",
      accountId: "a1",
      toAccountId: null,
      categoryId: "c1",
      subcategoryId: null,
      amountMinor: 1000,
      occurredOn: "2026-01-10",
      occurredAt: null,
      description: null,
      recurringRuleId: null,
      importBatchId: null,
      importFingerprint: null,
      createdAt: "2026-01-10T00:00:00.000Z",
      occurrenceId: null,
    },
  ] as never;

  it("restores with a token made for this user", async () => {
    const token = createFinanceUndoToken({ userId: "u1", rows }, undoSecret());
    const res = await call(restore, "POST", "transactions/restore", { body: { token } });
    expect(res.status).toBe(200);
    expect(core.restoreTransactionsCore).toHaveBeenCalledWith("u1", rows);
  });

  it("refuses another user's token", async () => {
    const token = createFinanceUndoToken({ userId: "u2", rows }, undoSecret());
    const res = await call(restore, "POST", "transactions/restore", { body: { token } });
    expect(res.status).toBe(410);
    expect(core.restoreTransactionsCore).not.toHaveBeenCalled();
  });

  it("refuses an expired token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const token = createFinanceUndoToken({ userId: "u1", rows }, undoSecret());
      vi.setSystemTime(Date.now() + FINANCE_UNDO_TTL_MS + 1000);
      const res = await call(restore, "POST", "transactions/restore", { body: { token } });
      expect(res.status).toBe(410);
      expect((await res.json()).code).toBe("undo_expired");
    } finally {
      vi.useRealTimers();
    }
  });

  it("refuses a made-up token", async () => {
    expect((await call(restore, "POST", "transactions/restore", { body: { token: "nope" } })).status).toBe(410);
  });
});

describe("import", () => {
  const upload = (name: string, extra: Record<string, string> = {}) => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array([1, 2, 3])], name));
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    return form;
  };

  it("a missing file is a 422 import_file", async () => {
    const res = await call(previewImportRoute, "POST", "import/preview", { form: new FormData() });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("import_file");
  });

  it("only .xlsx is accepted", async () => {
    const res = await call(previewImportRoute, "POST", "import/preview", { form: upload("data.csv") });
    expect(res.status).toBe(422);
    expect(importer.previewImport).not.toHaveBeenCalled();
  });

  it("previews as the session's user", async () => {
    const res = await call(previewImportRoute, "POST", "import/preview", { form: upload("data.xlsx") });
    expect(res.status).toBe(200);
    expect(importer.previewImport).toHaveBeenCalledWith("u1", expect.objectContaining({ fileName: "data.xlsx", decisions: null }));
  });

  it("a commit without readable decisions is refused", async () => {
    const res = await call(commitImportRoute, "POST", "import/commit", { form: upload("data.xlsx") });
    expect(res.status).toBe(422);
    const bad = await call(commitImportRoute, "POST", "import/commit", { form: upload("data.xlsx", { decisions: "{not json" }) });
    expect(bad.status).toBe(422);
    expect(importer.commitImport).not.toHaveBeenCalled();
  });

  it("a changed file is a 409", async () => {
    const { FinanceValidationError } = await import("@/lib/finance/errors");
    importer.previewImport.mockRejectedValueOnce(new FinanceValidationError("import_changed", "The file changed."));
    const res = await call(previewImportRoute, "POST", "import/preview", { form: upload("data.xlsx") });
    expect(res.status).toBe(409);
  });
});
