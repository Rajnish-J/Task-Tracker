import { Pressable, Text, View } from "react-native";

import { useTheme } from "~/theme/theme";

// A row of mutually exclusive options (theme, font, week start...).
export function Choice<T extends string | number>({
  label, value, options, onChange,
}: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => !on && onChange(o.value)}
              style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }}
            >
              <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: font.medium }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 12, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17 }}>{title}</Text>
      {children}
    </View>
  );
}

// Multi-select chips (e.g. weekdays, tags).
export function ChipGroup<T extends string | number>({
  label, values, options, onChange,
}: { label: string; values: T[]; options: { value: T; label: string }[]; onChange: (v: T[]) => void }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = values.includes(o.value);
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(on ? values.filter((v) => v !== o.value) : [...values, o.value])}
              style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }}
            >
              <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: font.medium }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
