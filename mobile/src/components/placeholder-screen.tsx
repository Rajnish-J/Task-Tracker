import { Text, View } from "react-native";

import { useTheme } from "~/theme/theme";

// Stand-in until the module's screens land (Android specs 10–12).
export function PlaceholderScreen({ title, note }: { title: string; note: string }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 24 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 20 }}>{title}</Text>
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center" }}>{note}</Text>
    </View>
  );
}
