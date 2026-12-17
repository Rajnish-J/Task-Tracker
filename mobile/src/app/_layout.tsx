import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { OverlayProvider } from "~/components/ui/overlays";
import { UpdateScreen } from "~/components/update-screen";
import { useVersionGate } from "~/lib/version/use-version-gate";
import { OfflineBanner } from "~/components/offline-banner";
import { startOnlineTracking } from "~/lib/data/online";
import { AuthProvider } from "~/lib/auth/auth-context";
import { ThemeProvider, useTheme } from "~/theme/theme";
import { persistOptions, queryClient } from "~/lib/data/query-client";

function Shell() {
  const { colors, isDark } = useTheme();
  const gate = useVersionGate();
  if (gate.blocked) return <UpdateScreen apkUrl={gate.apkUrl} minAppVersion={gate.minAppVersion} />;
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <OfflineBanner />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => startOnlineTracking(), []);
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <ThemeProvider>
        <AuthProvider>
          <OverlayProvider>
            <Shell />
          </OverlayProvider>
        </AuthProvider>
      </ThemeProvider>
    </PersistQueryClientProvider>
  );
}
