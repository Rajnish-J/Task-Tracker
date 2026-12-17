import { Tabs } from "expo-router";
import type { LucideIcon } from "lucide-react-native";

import { MODULE_ACCENTS, type ModuleKey } from "~/theme/tokens";
import { useTheme } from "~/theme/theme";

import { ModuleHeader } from "./module-header";

type Icon = LucideIcon;

// Bottom tabs for one module. Each tab is a route file next to the layout; "more"
// is the tab holding settings, notifications and devices.
export function ModuleTabs({ module, tabs, hidden = [] }: { module: ModuleKey; tabs: { name: string; title: string; icon: Icon }[]; hidden?: string[] }) {
  const { colors, font } = useTheme();
  return (
    <Tabs
      screenOptions={{
        header: () => <ModuleHeader />,
        tabBarActiveTintColor: MODULE_ACCENTS[module].from,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: font.medium },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {tabs.map(({ name, title, icon: Icon }) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color, size }) => <Icon color={color} size={size} /> }} />
      ))}
      {hidden.map((name) => (
        <Tabs.Screen key={name} name={name} options={{ href: null }} />
      ))}
    </Tabs>
  );
}
