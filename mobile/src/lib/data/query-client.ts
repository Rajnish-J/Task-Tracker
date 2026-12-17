import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "~/lib/api/client";

const DAY = 24 * 60 * 60 * 1000;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Kept long enough to survive in the persisted cache for offline reading.
      gcTime: 7 * DAY,
      // Show cached data offline instead of pausing; retry only network blips.
      networkMode: "offlineFirst",
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
    // Writes never queue offline: they fail fast with a clear message (see useApiMutation).
    mutations: { networkMode: "always", retry: false },
  },
});

export const CACHE_KEY = "tasktracker.query-cache";
export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: CACHE_KEY, throttleTime: 1000 });
export const persistOptions = { persister, maxAge: 7 * DAY, buster: "v1" };

// Sign-out: drop every cached read, in memory and on the device.
export async function wipeCache() {
  queryClient.clear();
  await persister.removeClient();
  await AsyncStorage.removeItem(CACHE_KEY);
}
