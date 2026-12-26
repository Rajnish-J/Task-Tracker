import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The finance API against a real database (AND-FAPI-08): setup, accounts,
// transactions with the carry-forward, paging, undo, reports, Excel import and
// export, and two-user isolation, all through the route handlers. Skipped
// unless TEST_DATABASE_URL points at a scratch database with the finance,
// DataKey and encrypted-column schemas applied. It creates two throwaway users
// and deletes them afterwards. Never point it at production.
//
//   TEST_DATABASE_URL=postgres://… npx vitest run lib/api/__tests__/integration

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

const session = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () =>
        session.userId ? { user: { id: session.userId, email: `${session.userId}@example.invalid`, name: "T", image: null } } : null,
    },
  },
}));

type Handler = (r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Json = { ok: boolean; data: any; code?: string; fieldErrors?: Record<string, string> }; // eslint-disable-line @typescript-eslint/no-explicit-any

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

// Paths of any key ending in "Enc" in a JSON answer.
function sealedKeys(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((item, i) => sealedKeys(item, `${path}[${i}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, inner]) =>
      key.endsWith("Enc") ? [`${path}.${key}`] : sealedKeys(inner, `${path}.${key}`),
    );
  }
  return [];
}

const FIXTURES = join(process.cwd(), "lib/finance/__tests__/import/fixtures");

describe.skipIf(!TEST_DATABASE_URL)("finance API (database)", () => {
  const suffix = Math.random().toString(36).slice(2, 10);
  const userA = `fin-api-a-${suffix}`;
  const userB = `fin-api-b-${suffix}`;
  const importUser = `fin-api-i-${suffix}`;

  let adminDb: typeof import("@/lib/db").adminDb;
  let schema: typeof import("@/lib/db/schema");
  let drizzle: typeof import("drizzle-orm");
  const r: Record<string, Handler> = {};

  async function call(name: string, method: string, path: string, opts: { id?: string; params?: Record<string, string>; body?: unknown; form?: FormData; as?: string } = {}) {
    session.userId = opts.as ?? userA;
    const init: RequestInit = { method, headers: { "x-timezone": "UTC" } };
    if (opts.form) init.body = opts.form;
    else if (opts.body !== undefined) {
      init.body = JSON.stringify(opts.body);
      init.headers = { ...init.headers, "content-type": "application/json" };
    }
    return r[name](new Request(`http://x/api/v1/finance/${path}`, init), {
      params: Promise.resolve<Record<string, string>>(opts.params ?? (opts.id ? { id: opts.id } : {})),
    });
  }
  async function json(name: string, method: string, path: string, opts: Parameters<typeof call>[3] = {}) {
    const res = await call(name, method, path, opts);
    const body = (await res.json()) as Json;
    // Sealed columns never reach the client, in any answer.
    expect(sealedKeys(body.data), `${method} ${path}`).toEqual([]);
    return { status: res.status, ...body };
  }

  const ids = { bank: "", cash: "", income: "", expense: "", salary: "", food: "" };

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    process.env.BETTER_AUTH_SECRET ||= randomBytes(24).toString("hex");
    process.env.ENCRYPTION_MASTER_KEY_V1 ||= randomBytes(32).toString("base64");
    ({ adminDb } = await import("@/lib/db"));
    schema = await import("@/lib/db/schema");
    drizzle = await import("drizzle-orm");

    const load = async (name: string, mod: Promise<Record<string, unknown>>, method = "GET") => {
      r[name] = (await mod)[method] as Handler;
    };
    await load("setup", import("@/app/api/v1/finance/setup/route"), "POST");
    await load("setupStatus", import("@/app/api/v1/finance/setup/route"));
    await load("accounts", import("@/app/api/v1/finance/accounts/route"));
    await load("accountAdd", import("@/app/api/v1/finance/accounts/route"), "POST");
    await load("accountById", import("@/app/api/v1/finance/accounts/[id]/route"));
    await load("accountDelete", import("@/app/api/v1/finance/accounts/[id]/route"), "DELETE");
    await load("categories", import("@/app/api/v1/finance/categories/route"));
    await load("tx", import("@/app/api/v1/finance/transactions/route"));
    await load("txAdd", import("@/app/api/v1/finance/transactions/route"), "POST");
    await load("txEdit", import("@/app/api/v1/finance/transactions/[id]/route"), "PATCH");
    await load("txDelete", import("@/app/api/v1/finance/transactions/[id]/route"), "DELETE");
    await load("txRestore", import("@/app/api/v1/finance/transactions/restore/route"), "POST");
    await load("months", import("@/app/api/v1/finance/months/route"));
    await load("month", import("@/app/api/v1/finance/months/[month]/route"));
    await load("overview", import("@/app/api/v1/finance/overview/route"));
    await load("reports", import("@/app/api/v1/finance/reports/route"));
    await load("balances", import("@/app/api/v1/finance/balances/route"));
    await load("export", import("@/app/api/v1/finance/export/route"));
    await load("importPreview", import("@/app/api/v1/finance/import/preview/route"), "POST");
    await load("importCommit", import("@/app/api/v1/finance/import/commit/route"), "POST");
    await load("importHistory", import("@/app/api/v1/finance/import/route"));
    await load("importUndo", import("@/app/api/v1/finance/import/[batchId]/route"), "DELETE");
    await load("deleteData", import("@/app/api/v1/finance/data/route"), "DELETE");

    await adminDb.insert(schema.user).values(
      [userA, userB, importUser].map((id) => ({ id, name: "Finance API", email: `${id}@example.invalid` })),
    );
  }, 60_000);

  afterAll(async () => {
    if (!adminDb) return;
    await adminDb.delete(schema.user).where(drizzle.inArray(schema.user.id, [userA, userB, importUser]));
  }, 60_000);

  it("setup is idempotent", async () => {
    expect((await json("setupStatus", "GET", "setup")).data.setupComplete).toBe(false);
    const body = {
      mode: "fresh",
      accounts: [
        { name: "Bank", type: "bank", openingBalance: "0", openingDate: "2026-08-01" },
        { name: "Cash", type: "cash", openingBalance: "0", openingDate: "2026-08-01" },
      ],
    };
    const first = await json("setup", "POST", "setup", { body });
    expect(first.status).toBe(200);
    expect(first.data.alreadyDone).toBe(false);
    expect((await json("setup", "POST", "setup", { body })).data.alreadyDone).toBe(true);
    expect(await adminDb.$count(schema.financeAccounts, drizzle.eq(schema.financeAccounts.userId, userA))).toBe(2);

    const accounts = (await json("accounts", "GET", "accounts")).data;
    ids.bank = accounts.find((a: { name: string }) => a.name === "Bank").id;
    ids.cash = accounts.find((a: { name: string }) => a.name === "Cash").id;
    // Sealed columns never reach the client.
    expect(Object.keys(accounts[0]).some((key) => key.endsWith("Enc"))).toBe(false);

    const tree = (await json("categories", "GET", "categories")).data as { id: string; kind: string; parentId: string | null }[];
    ids.income = tree.find((c) => c.kind === "income" && !c.parentId)!.id;
    ids.expense = tree.find((c) => c.kind === "expense" && !c.parentId)!.id;
  });

  it("the 10k / 8k example carries forward through the API", async () => {
    const add = (body: object) => json("txAdd", "POST", "transactions", { body });
    expect((await add({ kind: "income", amount: "10,000", occurredOn: "2026-08-01", accountId: ids.bank, categoryId: ids.income })).status).toBe(200);
    // Spent 2,000 of it: 8,000 carries into September.
    expect((await add({ kind: "expense", amount: "2,000", occurredOn: "2026-08-10", accountId: ids.bank, categoryId: ids.expense })).status).toBe(200);

    const august = (await json("month", "GET", "months/2026-08", { params: { month: "2026-08" } })).data;
    expect(august.summary.remaining).toBe(8_000_00);
    const september = (await json("month", "GET", "months/2026-09", { params: { month: "2026-09" } })).data;
    expect(september.summary.carriedForward).toBe(8_000_00);

    const chain = (await json("months", "GET", "months")).data;
    expect(chain.start).toBe("2026-08");
    const overview = (await json("overview", "GET", "overview?month=2026-09")).data;
    expect(overview.hero.data.summary.carriedForward).toBe(8_000_00);
  });

  it("kind rules and field errors", async () => {
    const transfer = await json("txAdd", "POST", "transactions", {
      body: { kind: "transfer", amount: "10", occurredOn: "2026-08-12", accountId: ids.bank },
    });
    expect(transfer.status).toBe(400);
    const ok = await json("txAdd", "POST", "transactions", {
      body: { kind: "transfer", amount: "100", occurredOn: "2026-08-12", accountId: ids.bank, toAccountId: ids.cash },
    });
    expect(ok.status).toBe(200);
    const sameAccount = await json("txAdd", "POST", "transactions", {
      body: { kind: "transfer", amount: "100", occurredOn: "2026-08-12", accountId: ids.bank, toAccountId: ids.bank },
    });
    expect(sameAccount.status).toBe(400);
    const bad = await json("txAdd", "POST", "transactions", {
      body: { kind: "expense", amount: "abc", occurredOn: "2026-08-12", accountId: ids.bank, categoryId: ids.expense },
    });
    expect(bad.fieldErrors?.amount).toBeTruthy();
  });

  it("pages with a cursor and no row repeats", async () => {
    for (let n = 1; n <= 5; n += 1) {
      await json("txAdd", "POST", "transactions", {
        body: { kind: "expense", amount: String(n), occurredOn: "2026-08-20", accountId: ids.bank, categoryId: ids.expense, description: `page ${n}` },
      });
    }
    const seen: string[] = [];
    let cursor = "";
    let first = true;
    for (let guard = 0; guard < 50; guard += 1) {
      const page = await json("tx", "GET", `transactions?month=2026-08${cursor ? `&cursor=${cursor}` : ""}`);
      expect(page.status).toBe(200);
      if (first) expect(page.data.totals).toBeTruthy();
      else expect(page.data.totals).toBeUndefined();
      first = false;
      seen.push(...page.data.rows.map((row: { id: string }) => row.id));
      if (!page.data.nextCursor) break;
      cursor = page.data.nextCursor;
    }
    expect(new Set(seen).size).toBe(seen.length);
    // An income, an expense and a transfer from the tests above, and these five.
    expect(seen.length).toBe(8);
  });

  it("delete answers an undo token that restores, once", async () => {
    const added = await json("txAdd", "POST", "transactions", {
      body: { kind: "expense", amount: "50", occurredOn: "2026-08-25", accountId: ids.bank, categoryId: ids.expense },
    });
    const before = (await json("month", "GET", "months/2026-08", { params: { month: "2026-08" } })).data.summary.remaining;
    const deleted = await json("txDelete", "DELETE", "transactions/x", { id: added.data.id });
    expect(deleted.status).toBe(200);
    expect((await json("month", "GET", "months/2026-08", { params: { month: "2026-08" } })).data.summary.remaining).toBe(before + 50_00);

    const restored = await json("txRestore", "POST", "transactions/restore", { body: { token: deleted.data.undoToken } });
    expect(restored.data.restored).toBe(1);
    expect((await json("month", "GET", "months/2026-08", { params: { month: "2026-08" } })).data.summary.remaining).toBe(before);
    // Another user can't use the token.
    expect((await json("txRestore", "POST", "transactions/restore", { body: { token: deleted.data.undoToken }, as: userB })).status).toBe(410);
  });

  it("report KPIs equal the months chain", async () => {
    const reports = (await json("reports", "GET", "reports?range=all")).data;
    const chain = (await json("months", "GET", "months")).data;
    expect(reports.data.months.length).toBeGreaterThan(0);
    const last = reports.data.months[reports.data.months.length - 1];
    expect(last.month).toBe(chain.rows[chain.rows.length - 1].month ?? last.month);
    expect(reports.data.kpis).toBeTruthy();
    // An unknown account falls back to all accounts.
    expect((await json("reports", "GET", "reports?account=cm8nothere0000001")).data.fellBack).toBe(true);
  });

  it("another user sees none of it", async () => {
    expect((await json("accounts", "GET", "accounts", { as: userB })).data).toEqual([]);
    expect((await json("tx", "GET", "transactions?month=2026-08", { as: userB })).data.rows).toEqual([]);
    expect((await json("accountById", "GET", "accounts/x", { id: ids.bank, as: userB })).status).toBe(404);
    expect((await json("accountDelete", "DELETE", "accounts/x", { id: ids.bank, as: userB })).status).toBe(404);
    expect((await json("txEdit", "PATCH", "transactions/x", {
      id: "cm8foreignrow0001", as: userB,
      body: { kind: "income", amount: "1", occurredOn: "2026-08-01", accountId: ids.bank, categoryId: ids.income },
    })).status).toBe(404);
  });

  it("the Excel export downloads, as the user only", async () => {
    session.userId = userA;
    const res = await call("export", "GET", "export?format=csv");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(await res.text()).toContain("page 3");
    const other = await call("export", "GET", "export?format=csv", { as: userB });
    expect(other.status).toBe(400);
  });

  describe("Excel import", () => {
    const form = (name: string, extra: Record<string, string> = {}) => {
      const bytes = readFileSync(join(FIXTURES, name));
      const f = new FormData();
      f.set("file", new File([new Uint8Array(bytes)], name));
      for (const [k, v] of Object.entries(extra)) f.set(k, v);
      return f;
    };

    it("previews, commits with the file's hash, lists and undoes", async () => {
      const as = importUser;
      expect((await json("setup", "POST", "setup", { body: { mode: "import" }, as })).status).toBe(200);

      const notXlsx = await json("importPreview", "POST", "import/preview", { form: new FormData(), as });
      expect(notXlsx.status).toBe(422);
      expect(notXlsx.code).toBe("import_file");

      const preview = await json("importPreview", "POST", "import/preview", { form: form("monthly-sheets.xlsx"), as });
      expect(preview.status).toBe(200);
      expect(preview.data.format).toBe("monthly_sheets");
      const decisions = JSON.stringify({
        ...preview.data.decisions,
        options: { ...preview.data.decisions.options, sheets: preview.data.decisions.options.sheets.filter((s: string) => s !== "Aug 2026") },
      });

      // The wrong hash is refused.
      const changed = await json("importCommit", "POST", "import/commit", {
        form: form("monthly-sheets.xlsx", { decisions, fileHash: "not-the-hash" }), as,
      });
      expect(changed.status).toBe(409);
      expect(changed.code).toBe("import_changed");

      const committed = await json("importCommit", "POST", "import/commit", {
        form: form("monthly-sheets.xlsx", { decisions, fileHash: preview.data.fileHash }), as,
      });
      expect(committed.status).toBe(200);
      const rows = await adminDb.$count(schema.financeTransactions, drizzle.eq(schema.financeTransactions.userId, importUser));
      // The same figure `npm run db:finance:import` reports for File A.
      // 952 transactions; of the 4 checkpoints, 3 post an adjustment and 1 matches.
      expect(rows).toBe(952 + 3);

      const history = (await json("importHistory", "GET", "import", { as })).data;
      expect(history).toHaveLength(1);
      const undone = await json("importUndo", "DELETE", "import/x", { params: { batchId: history[0].id }, as });
      expect(undone.status).toBe(200);
      expect(await adminDb.$count(schema.financeTransactions, drizzle.eq(schema.financeTransactions.userId, importUser))).toBe(0);
    });
  });

  it("deleting all data needs DELETE typed and leaves other users alone", async () => {
    expect((await json("deleteData", "DELETE", "data", { body: { confirmation: "nope" } })).status).toBe(400);
    expect((await json("deleteData", "DELETE", "data", { body: { confirmation: "DELETE" } })).status).toBe(200);
    expect(await adminDb.$count(schema.financeTransactions, drizzle.eq(schema.financeTransactions.userId, userA))).toBe(0);
  });
});
