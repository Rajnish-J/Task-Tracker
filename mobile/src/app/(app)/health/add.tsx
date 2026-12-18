import { useRouter, type Href } from "expo-router";
import { Pressable, ScrollView, Text } from "react-native";

import { useTheme } from "~/theme/theme";

const OPTIONS: { label: string; note: string; href: Href }[] = [
  { label: "Water", note: "A glass, bottle or custom amount", href: "/health/add-water" },
  { label: "Meal", note: "Search foods, quick add or repeat", href: "/health/add-meal" },
  { label: "Steps", note: "Today's step count", href: "/health/add-steps" },
  { label: "Workout", note: "Type, duration and intensity", href: "/health/add-workout" },
  { label: "Weigh-in", note: "Weight and body measures", href: "/health/add-weight" },
];

export default function Add() {
  const { colors, font } = useTheme();
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      {OPTIONS.map((o) => (
        <Pressable
          key={o.label} accessibilityRole="button" accessibilityLabel={`Add ${o.label}. ${o.note}`} onPress={() => router.push(o.href)}
          style={{ minHeight: 64, justifyContent: "center", padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
        >
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17 }}>{o.label}</Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>{o.note}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
