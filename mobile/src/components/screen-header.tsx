import { Stack } from "expo-router";

import { useTheme } from "~/theme/theme";

// A themed back-button header for screens outside the module tabs.
export function ScreenHeader({ title }: { title: string }) {
  const { colors, font } = useTheme();
  return (
    <Stack.Screen
      options={{
        headerShown: true,
        title,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.foreground,
        headerTitleStyle: { fontFamily: font.bold },
        headerShadowVisible: false,
      }}
    />
  );
}
