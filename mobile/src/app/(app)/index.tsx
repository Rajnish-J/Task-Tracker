import { Text, View } from "react-native";

import { HeartPulse, LayoutDashboard, Wallet } from "~/theme/icons";
import { MODULE_ACCENTS } from "~/theme/tokens";
import { useTheme } from "~/theme/theme";

export default function Home() {
  const { colors, font } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: colors.background }}>
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>Task Tracker</Text>
      <View style={{ flexDirection: "row", gap: 16 }}>
        <LayoutDashboard color={MODULE_ACCENTS.tasks.from} />
        <HeartPulse color={MODULE_ACCENTS.health.from} />
        <Wallet color={MODULE_ACCENTS.finance.from} />
      </View>
    </View>
  );
}
