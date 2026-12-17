import { CACHE_KEY, queryClient, wipeCache } from "~/lib/data/query-client";
import { OFFLINE_MESSAGE } from "~/lib/data/online";
import { ApiError } from "~/lib/api/client";

const mockStorage = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStorage.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStorage.set(k, v),
    removeItem: async (k: string) => void mockStorage.delete(k),
  },
}));
jest.mock("@react-native-community/netinfo", () => ({ addEventListener: jest.fn() }));
jest.mock("expo-secure-store", () => ({ deleteItemAsync: jest.fn(async () => {}) }));


describe("data layer", () => {
  it("wipes cached reads on sign-out", async () => {
    queryClient.setQueryData(["tasks"], [1, 2]);
    mockStorage.set(CACHE_KEY, "{}");
    await wipeCache();
    expect(queryClient.getQueryData(["tasks"])).toBeUndefined();
    expect(mockStorage.has(CACHE_KEY)).toBe(false);
  });

  it("offline writes carry a clear message", () => {
    const e = new ApiError("offline", OFFLINE_MESSAGE);
    expect(e.message).toMatch(/offline/i);
  });
});
