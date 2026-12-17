import { usePathname, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SpaceSwitcher } from "~/components/space-switcher";
import { useAuth } from "~/lib/auth/auth-context";
import { useUnreadCount } from "~/lib/notifications";
import { MODULES, moduleFromPath } from "~/lib/modules";
import { MODULE_ACCENTS } from "~/theme/tokens";
import { useTheme } from "~/theme/theme";

// Header on every module screen: the three module chips (one tap to switch) and
// the profile chip, which opens More (settings, notifications, devices).
export function ModuleHeader() {
  const { colors, font } = useTheme();
  const { state } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const current = moduleFromPath(pathname);
  const unread = useUnreadCount();
  const name = state.status === "signedIn" ? state.user.name : "";

  return (
    <View style={{ backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: current === "tasks" ? 8 : 0 }}>
    <View
      style={{
        flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: insets.top + 8,
        paddingBottom: 8, paddingHorizontal: 12, backgroundColor: colors.background,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        {MODULES.map((m) => {
          const active = m.key === current;
          const accent = MODULE_ACCENTS[m.key].from;
          const Icon = m.icon;
          return (
            <Pressable
              key={m.key}
              accessibilityRole="button"
              accessibilityLabel={m.label}
              accessibilityState={{ selected: active }}
              onPress={() => !active && router.replace(m.href)}
              style={{
                flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999,
                backgroundColor: active ? accent : colors.muted,
              }}
            >
              <Icon size={18} color={active ? "#fff" : colors.mutedForeground} />
              {active ? <Text style={{ color: "#fff", fontFamily: font.medium, fontSize: 13 }}>{m.label}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Profile and settings"
        onPress={() => router.push("/settings")}
        style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondary }}
      >
        <Text style={{ color: colors.foreground, fontFamily: font.bold }}>{(name[0] ?? "?").toUpperCase()}</Text>
        {unread > 0 ? (
          <View accessibilityLabel={`${unread} unread notifications`} style={{ position: "absolute", top: -2, right: -2, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, backgroundColor: colors.destructive, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: "#fff", fontSize: 10, fontFamily: font.bold }}>{unread > 9 ? "9+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
    {current === "tasks" ? <SpaceSwitcher /> : null}
    </View>
  );
}
