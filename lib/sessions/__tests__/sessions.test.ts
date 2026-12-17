import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listSessions: vi.fn(),
  getSession: vi.fn(),
  revokeSession: vi.fn(),
  revokeOtherSessions: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ auth: { api } }));
vi.mock("@/lib/db", () => ({ db: {}, adminDb: {} }));

import { MutationError } from "@/lib/db/mutations";

import { listSessionsCore, revokeOtherSessionsCore, revokeSessionCore } from "../core";
import { deviceLabel } from "../device";

const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const t = (n: number) => new Date(2026, 0, n);
const sessions = [
  { id: "s1", token: "tok1", userAgent: CHROME_WIN, ipAddress: "1.1.1.1", createdAt: t(1), updatedAt: t(2), expiresAt: t(30) },
  { id: "s2", token: "tok2", userAgent: "okhttp/4.12", ipAddress: null, createdAt: t(3), updatedAt: t(9), expiresAt: t(30) },
];
const h = new Headers();

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.listSessions.mockResolvedValue(sessions);
  api.getSession.mockResolvedValue({ session: { id: "s1" }, user: { id: "u" } });
});

describe("deviceLabel", () => {
  it("names browsers and systems", () => {
    expect(deviceLabel(CHROME_WIN)).toBe("Chrome on Windows");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17 Mobile Safari/604")).toBe("Safari on iOS");
    expect(deviceLabel("Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0")).toBe("Firefox on Linux");
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0) Chrome/126 Safari/537 Edg/126")).toBe("Edge on Windows");
  });
  it("recognises the app and empty agents", () => {
    expect(deviceLabel("okhttp/4.12")).toBe("Android app");
    expect(deviceLabel(null)).toBe("Unknown device");
  });
});

describe("listSessionsCore", () => {
  it("marks this device first, never exposes tokens, and reports last activity", async () => {
    const list = await listSessionsCore(h);
    expect(list.map((s) => [s.id, s.current])).toEqual([["s1", true], ["s2", false]]);
    expect(list[1].lastActiveAt).toBe(t(9).toISOString());
    expect(JSON.stringify(list)).not.toContain("tok");
  });
});

describe("revoking", () => {
  it("revokes another device by id, using its token", async () => {
    await revokeSessionCore(h, "s2");
    expect(api.revokeSession).toHaveBeenCalledWith({ headers: h, body: { token: "tok2" } });
  });
  it("refuses unknown ids (including other users') and the current device", async () => {
    await expect(revokeSessionCore(h, "nope")).rejects.toMatchObject({ code: "not_found" });
    await expect(revokeSessionCore(h, "s1")).rejects.toBeInstanceOf(MutationError);
    expect(api.revokeSession).not.toHaveBeenCalled();
  });
  it("signs out other devices and reports how many", async () => {
    expect(await revokeOtherSessionsCore(h)).toBe(1);
    expect(api.revokeOtherSessions).toHaveBeenCalledWith({ headers: h });
  });
});
