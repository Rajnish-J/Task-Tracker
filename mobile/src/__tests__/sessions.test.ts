import { api, ApiError, setUnauthorizedHandler } from "~/lib/api/client";

const mockStore = new Map<string, string>([["tasktracker.token", "tok"]]);
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItemAsync: async (k: string) => void mockStore.delete(k),
}));

describe("a revoked session", () => {
  it("clears the token and lands on sign-in on the next request", async () => {
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);
    globalThis.fetch = jest.fn().mockResolvedValue({
      status: 401,
      json: async () => ({ ok: false, code: "unauthorized", message: "Sign in to continue." }),
    }) as unknown as typeof fetch;
    await expect(api("/sessions")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(mockStore.has("tasktracker.token")).toBe(false);
  });
});
