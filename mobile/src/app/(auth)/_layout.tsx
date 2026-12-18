import { Redirect, Stack } from "expo-router";

import { useAuth } from "~/lib/auth/auth-context";
import { useTheme } from "~/theme/theme";

export default function AuthLayout() {
  const { state } = useAuth();
  const { colors } = useTheme();
  if (state.status === "signedIn") return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
