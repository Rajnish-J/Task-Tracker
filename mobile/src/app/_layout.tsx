import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Stack } from "expo-router";
import { useEffect } from "react";

import { OfflineBanner } from "~/components/offline-banner";
import { startOnlineTracking } from "~/lib/data/online";
import { persistOptions, queryClient } from "~/lib/data/query-client";

export default function RootLayout() {
  useEffect(() => startOnlineTracking(), []);
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <OfflineBanner />
      <Stack screenOptions={{ headerShown: false }} />
    </PersistQueryClientProvider>
  );
}
