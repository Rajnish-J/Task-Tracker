import { Redirect, Stack } from "expo-router";
import { ActivityIndicator, View } from "react-native";

import { SpaceProvider } from "~/lib/space/space-context";
import { useAuth } from "~/lib/auth/auth-context";
import { useReminders } from "~/lib/reminders/use-reminders";
import { useTheme } from "~/theme/theme";

function Reminders() {
  useReminders();
  return null;
}

// Everything past sign-in lives here; signed-out visitors are sent to sign-in.
export default function AppLayout() {
  const { state } = useAuth();
  const { colors } = useTheme();
  if (state.status === "loading")
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.foreground} />
      </View>
    );
  if (state.status === "signedOut") return <Redirect href="/sign-in" />;
  return (
    <SpaceProvider>
      <Reminders />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </SpaceProvider>
  );
}
