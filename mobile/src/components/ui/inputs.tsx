import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View, type ScrollViewProps } from "react-native";

import { Field } from "~/components/ui/form";
import { groupAmountText, parseNumber, sanitizeAmount } from "~/lib/ui/forms";
import { useTheme } from "~/theme/theme";

type Common = { label: string; error?: string; placeholder?: string };

export const TextField = (p: Common & { value: string; onChangeText: (v: string) => void; multiline?: boolean; maxLength?: number }) => (
  <Field {...p} autoCapitalize="sentences" />
);

/** Decimal or whole number; the value is the typed text so partial input like "12." survives. */
export function NumberField({ value, onChange, integer, ...p }: Common & { value: string; onChange: (v: string) => void; integer?: boolean }) {
  return (
    <Field
      {...p}
      value={value}
      keyboardType={integer ? "number-pad" : "decimal-pad"}
      onChangeText={(t) => {
        const next = integer ? t.replace(/\D/g, "") : t.replace(/[^\d.-]/g, "");
        onChange(next === "" || parseNumber(next) !== null || next === "-" || next.endsWith(".") ? next : value);
      }}
    />
  );
}

/** ₹ amount in rupees with Indian grouping. `value` is the displayed text; use textToPaise to read paise. */
export function AmountField({ value, onChange, ...p }: Common & { value: string; onChange: (v: string) => void }) {
  return (
    <Field
      {...p}
      value={value ? `₹${groupAmountText(value)}` : ""}
      keyboardType="decimal-pad"
      placeholder={p.placeholder ?? "₹0"}
      onChangeText={(t) => onChange(sanitizeAmount(t.replace(/,/g, "")))}
      accessibilityHint="Amount in rupees"
    />
  );
}

export function SelectField<T extends string | number>({ label, value, options, onChange, error, placeholder = "Select" }: Common & {
  value: T | null; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  const { colors, font } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current ?? placeholder}`}
        onPress={() => setOpen(true)}
        style={{ borderWidth: 1, borderColor: error ? colors.destructive : colors.input, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12 }}
      >
        <Text style={{ color: current ? colors.foreground : colors.mutedForeground, fontFamily: font.regular, fontSize: 16 }}>{current ?? placeholder}</Text>
      </Pressable>
      {error ? <Text style={{ color: colors.destructive, fontFamily: font.regular, fontSize: 13 }}>{error}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)" }} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={{ backgroundColor: colors.popover, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: "60%", paddingVertical: 8 }}>
          <ScrollView>
            {options.map((o) => (
              <Pressable
                key={String(o.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: o.value === value }}
                onPress={() => { onChange(o.value); setOpen(false); }}
                style={{ paddingHorizontal: 20, paddingVertical: 14 }}
              >
                <Text style={{ color: colors.foreground, fontFamily: o.value === value ? font.bold : font.regular, fontSize: 16 }}>{o.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** Scrolls above the keyboard and keeps taps working while it's open. */
export function FormScroll({ children, ...p }: ScrollViewProps) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 16, padding: 16 }} {...p}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
