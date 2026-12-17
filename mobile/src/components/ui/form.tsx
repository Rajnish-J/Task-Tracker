import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, type TextInputProps } from "react-native";

import { useTheme } from "~/theme/theme";

export function Field({ label, error, ...input }: { label: string; error?: string } & TextInputProps) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.mutedForeground}
        autoCapitalize="none"
        {...input}
        style={{
          borderWidth: 1, borderColor: error ? colors.destructive : colors.input, borderRadius: 8,
          paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, color: colors.foreground, fontFamily: font.regular, fontSize: 16,
        }}
      />
      {error ? <Text style={{ color: colors.destructive, fontFamily: font.regular, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

export function Button({
  title, onPress, busy, variant = "primary", disabled,
}: { title: string; onPress: () => void; busy?: boolean; variant?: "primary" | "outline" | "destructive"; disabled?: boolean }) {
  const { colors, font } = useTheme();
  const bg = variant === "primary" ? colors.primary : variant === "destructive" ? colors.destructive : "transparent";
  const fg = variant === "primary" ? colors.primaryForeground : variant === "destructive" ? "#fff" : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy || disabled}
      style={{
        backgroundColor: bg, borderRadius: 8, minHeight: 48, paddingVertical: 12, alignItems: "center", justifyContent: "center",
        borderWidth: variant === "outline" ? 1 : 0, borderColor: colors.border, opacity: busy || disabled ? 0.6 : 1,
      }}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontFamily: font.medium, fontSize: 16 }}>{title}</Text>}
    </Pressable>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { colors, font } = useTheme();
  return children ? <Text style={{ color: colors.destructive, fontFamily: font.regular, fontSize: 14 }}>{children}</Text> : null;
}

export function Divider({ label = "or" }: { label?: string }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}
