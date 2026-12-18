import { useRouter, type Href } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useAuth } from "~/lib/auth/auth-context";
import { Bell, Info, Settings, Smartphone, Sparkles } from "~/theme/icons";
import { useTheme } from "~/theme/theme";

export type Row = { label: string; href: Href; icon: LucideIcon };

const ROWS: Row[] = [
  { label: "AI Chat", href: "/chat", icon: Sparkles },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "Signed-in devices", href: "/sessions", icon: Smartphone },
  { label: "About & What's new", href: "/about", icon: Info },
];

// The "More" tab shared by every module.
export function MoreScreen({ extraRows = [] }: { extraRows?: Row[] }) {
  const { colors, font } = useTheme();
  const { state, signOut } = useAuth();
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }}>
      {state.status === "signedIn" ? (
        <View style={{ paddingVertical: 8 }}>
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 18 }}>{state.user.name}</Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>{state.user.email}</Text>
        </View>
      ) : null}
      {[...extraRows, ...ROWS].map(({ label, href, icon: Icon }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          onPress={() => router.push(href)}
          style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}
        >
          <Icon size={20} color={colors.foreground} />
          <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{label}</Text>
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" onPress={signOut} style={{ padding: 14, alignItems: "center" }}>
        <Text style={{ color: colors.destructive, fontFamily: font.medium, fontSize: 16 }}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}
