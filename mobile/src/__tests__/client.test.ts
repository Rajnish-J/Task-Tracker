import { api, ApiError, setUnauthorizedHandler } from "~/lib/api/client";

const mockStore = new Map<string, string>([["tasktracker.token", "tok"]]);
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));

const respond = (status: number, body: unknown) =>
  (globalThis.fetch = jest.fn().mockResolvedValue({ status, json: async () => body }) as unknown as typeof fetch);

describe("api client", () => {
  it("sends the bearer token and timezone, and unwraps data", async () => {
    respond(200, { ok: true, data: { id: 1 } });
    await expect(api("/me")).resolves.toEqual({ id: 1 });
    const [url, init] = (globalThis.fetch as jest.Mock).mock.calls[0];
    expect(String(url)).toContain("/api/v1/me");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(init.headers["X-Timezone"]).toBeTruthy();
  });

  it("throws the web's message and field errors", async () => {
    respond(400, { ok: false, code: "validation", message: "Fix the form.", fieldErrors: { name: "Required" } });
    const err = (await api("/tasks", { method: "POST", body: {} }).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("Fix the form.");
    expect(err.fieldErrors).toEqual({ name: "Required" });
  });

  it("clears the token and signals sign-in on 401", async () => {
    const handler = jest.fn();
    setUnauthorizedHandler(handler);
    respond(401, { ok: false, code: "unauthorized", message: "Sign in to continue.", fieldErrors: {} });
    await expect(api("/me")).rejects.toThrow("Sign in");
    expect(handler).toHaveBeenCalled();
    expect(mockStore.has("tasktracker.token")).toBe(false);
  });
});
