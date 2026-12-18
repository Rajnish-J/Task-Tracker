import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const getSession = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: (a: unknown) => getSession(a) } } }));
vi.mock("@/lib/db", () => ({ db: {} }));

import { apiHandler, errorResponse, statusForCode, todayForRequest } from "@/lib/api/handler";
import { getMeta } from "@/lib/api/meta";
import { MutationError } from "@/lib/db/mutations";
import { FinanceValidationError } from "@/lib/finance/errors";
import { HealthValidationError } from "@/lib/health/errors";

const USER = { user: { id: "u1", email: "a@b.c", name: "A", image: null } };
const req = (init?: RequestInit & { url?: string }) => new Request(init?.url ?? "http://x/api/v1/t", init);

beforeEach(() => {
  getSession.mockReset();
  getSession.mockResolvedValue(USER);
});

describe("auth", () => {
  it("answers 401 in the envelope without a session", async () => {
    getSession.mockResolvedValue(null);
    const res = await apiHandler({ handler: () => 1 })(req());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ ok: false, code: "unauthorized", message: "Sign in to continue.", fieldErrors: {} });
  });

  it("answers 401 when the token lookup throws", async () => {
    getSession.mockRejectedValue(new Error("bad token"));
    expect((await apiHandler({ handler: () => 1 })(req({ headers: { authorization: "Bearer nope" } }))).status).toBe(401);
  });

  it("passes the request headers to better-auth", async () => {
    await apiHandler({ handler: () => 1 })(req({ headers: { authorization: "Bearer t" } }));
    expect(getSession.mock.calls[0][0].headers.get("authorization")).toBe("Bearer t");
  });
});

describe("envelope", () => {
  it("wraps data", async () => {
    const res = await apiHandler({ handler: ({ user }) => ({ id: user.id }) })(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, data: { id: "u1" } });
  });

  it("parses the query and body, and reports field errors", async () => {
    const h = apiHandler({
      query: z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }),
      body: z.object({ name: z.string().min(2) }),
      handler: ({ query, body }) => ({ query, body }),
    });
    const ok = await h(req({ url: "http://x/a?month=2026-12", method: "POST", body: JSON.stringify({ name: "Ab" }) }));
    expect(await ok.json()).toEqual({ ok: true, data: { query: { month: "2026-12" }, body: { name: "Ab" } } });
    const bad = await h(req({ url: "http://x/a?month=x", method: "POST", body: "{}" }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).fieldErrors).toHaveProperty("month");
    const badBody = await h(req({ url: "http://x/a?month=2026-12", method: "POST", body: JSON.stringify({ name: "A" }) }));
    expect((await badBody.json()).fieldErrors).toHaveProperty("name");
  });

  it("rejects invalid JSON and oversized bodies", async () => {
    const h = apiHandler({ body: z.object({}), maxBodyBytes: 10, handler: () => 1 });
    expect((await h(req({ method: "POST", body: "{nope" }))).status).toBe(400);
    expect((await h(req({ method: "POST", body: JSON.stringify({ a: "x".repeat(50) }) }))).status).toBe(413);
  });
});

describe("error mapping", () => {
  it.each([
    [new MutationError("gone", "not_found"), 404, "not_found"],
    [new MutationError("bad", "invalid"), 400, "invalid"],
    [new MutationError("no", "forbidden"), 403, "forbidden"],
    [new FinanceValidationError("conflict", "taken", { name: "taken" }), 409, "conflict"],
    [new HealthValidationError("limit", "too big"), 422, "limit"],
  ])("%s", async (error, status, code) => {
    const res = errorResponse(error);
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(body).toMatchObject({ ok: false, code });
    expect(body.message).toBe((error as Error).message);
  });

  it("hides unknown errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await apiHandler({ handler: () => { throw new Error("secret db text"); } })(req());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });

  it("defaults unknown codes to 400", () => expect(statusForCode("weird")).toBe(400));
});

describe("timezone", () => {
  it("uses X-Timezone for today", () => {
    const tz = "Pacific/Kiritimati";
    const expected = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
    expect(todayForRequest(req({ headers: { "x-timezone": tz } }))).toBe(expected);
  });
  it("falls back to UTC for a missing or bad zone", () => {
    const utc = new Date().toISOString().slice(0, 10);
    expect(todayForRequest(req())).toBe(utc);
    expect(todayForRequest(req({ headers: { "x-timezone": "Not/AZone" } }))).toBe(utc);
  });
});

describe("meta", () => {
  it("returns the versions, readable without a session", async () => {
    vi.stubEnv("MIN_APP_VERSION", "1.2.0");
    vi.stubEnv("LATEST_APK_URL", "https://example.com/app.apk");
    expect(getMeta()).toEqual({ apiVersion: 1, minAppVersion: "1.2.0", apkUrl: "https://example.com/app.apk" });
    vi.unstubAllEnvs();
    expect(getMeta().minAppVersion).toBe("0.0.0");
    expect(getMeta().apkUrl).toBeNull();
    getSession.mockResolvedValue(null);
    const res = await apiHandler({ public: true, handler: () => getMeta() })(req());
    expect(res.status).toBe(200);
  });
});
