import { Pressable, Text, View } from "react-native";
import type { ReactNode } from "react";

import { formatMoney } from "@/lib/finance/money";

import { useTheme } from "~/theme/theme";

export const money = (minor: number, opts?: Parameters<typeof formatMoney>[1]) => formatMoney(minor, opts);

export function Card({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, gap: 8 }}>
      {title ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 16 }}>{title}</Text>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, font } = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={{ minHeight: 48, justifyContent: "center" }}>
      <Text style={{ color: colors.primary, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

/** A label above a big amount: the carry-forward equation's terms. */
export function Term({ label, value, negative, big, onPress }: { label: string; value: number; negative?: boolean; big?: boolean; onPress?: () => void }) {
  const { colors, font } = useTheme();
  const body = (
    <View>
      <Text style={{ color: colors.mutedForeground, fontFamily: font.medium, fontSize: 12, textTransform: "uppercase" }}>{label}</Text>
      <Text style={{ color: negative ? colors.destructive : colors.foreground, fontFamily: font.bold, fontSize: big ? 28 : 20 }}>{money(value)}</Text>
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${money(value)}. Explain`} onPress={onPress}>{body}</Pressable> : body;
}

/** A thin meter with a caption. `pct` is unclamped; the bar caps at 100. */
export function Meter({ pct, tone, label, caption, right }: { pct: number | null; tone: "neutral" | "warning" | "over"; label: string; caption: string; right?: string }) {
  const { colors, font } = useTheme();
  const width = pct === null ? 100 : Math.max(0, Math.min(pct, 100));
  const fill = tone === "over" ? colors.destructive : tone === "warning" ? "#f59e0b" : colors.foreground;
  return (
    <View style={{ gap: 4 }}>
      <View
        accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(width), text: caption }}
        style={{ height: 8, borderRadius: 4, backgroundColor: colors.muted, overflow: "hidden" }}
      >
        <View style={{ height: 8, width: `${width}%`, backgroundColor: fill, borderRadius: 4 }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: tone === "over" ? colors.destructive : colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{caption}</Text>
        {right ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{right}</Text> : null}
      </View>
    </View>
  );
}

export const SectionFailed = ({ name }: { name: string }) => {
  const { colors, font } = useTheme();
  return <Text style={{ color: colors.destructive, fontFamily: font.regular }}>Couldn&apos;t load {name}. Pull down to retry.</Text>;
};
