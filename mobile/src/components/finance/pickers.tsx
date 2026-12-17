import { Pressable, Text, View } from "react-native";

import { useTheme } from "~/theme/theme";

/** Chips for picking one thing (category, account). `value` "" means none. */
export function Chips<T extends string>({ label, value, options, onChange, allowNone }: {
  label: string; value: T | ""; options: { value: T; label: string }[]; onChange: (v: T | "") => void; allowNone?: boolean;
}) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }}
              onPress={() => onChange(on && allowNone ? "" : o.value)}
              style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }}
            >
              <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: font.medium }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
