import { Pressable, Text, View } from "react-native";

import { amountText, rowIcon, rowLabel, rowSubtitle } from "~/lib/finance/rows";
import type { TransactionListItem } from "~/lib/finance/types";
import { useTheme } from "~/theme/theme";

export function TransactionRow({ item, onPress, onLongPress, selected }: { item: TransactionListItem; onPress?: () => void; onLongPress?: () => void; selected?: boolean }) {
  const { colors, font } = useTheme();
  const muted = item.kind === "transfer" || item.kind === "adjustment";
  const tone = item.kind === "income" ? "#059669" : muted ? colors.mutedForeground : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: !!selected }}
      accessibilityLabel={`${rowLabel(item)}, ${amountText(item)}, ${rowSubtitle(item)}`}
      onPress={onPress} onLongPress={onLongPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6, backgroundColor: selected ? colors.accent : "transparent" }}
    >
      <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: colors.muted, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 16, color: colors.mutedForeground }}>{rowIcon(item)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 15 }}>{rowLabel(item)}</Text>
        <Text numberOfLines={1} style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{rowSubtitle(item)}</Text>
      </View>
      <Text style={{ color: tone, fontFamily: font.bold, fontSize: 15 }}>{amountText(item)}</Text>
    </Pressable>
  );
}
