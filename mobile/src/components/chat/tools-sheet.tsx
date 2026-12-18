import { useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";

import { ALL_TOOL_NAMES, TOOL_CATALOG } from "@/lib/ai/tool-catalog";
import type { Preferences } from "@/lib/preferences";
import { BottomSheet } from "~/components/ui/overlays";
import { useTheme } from "~/theme/theme";

export function ToolsSheet({ visible, onClose, chat, onAutoSelect, onToggle }: {
  visible: boolean; onClose: () => void; chat: Preferences["chat"];
  onAutoSelect: (next: boolean) => void; onToggle: (names: string[], enabled: boolean) => void;
}) {
  const { colors, font } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const off = new Set(chat.disabledTools);
  const title = { color: colors.foreground, fontFamily: font.medium, fontSize: 15 } as const;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 } as const;
  const row = { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 } as const;

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Tools">
      <Text style={muted}>{ALL_TOOL_NAMES.filter((n) => !off.has(n)).length} of {ALL_TOOL_NAMES.length} enabled</Text>
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Text style={title}>Auto-select tools</Text>
          <Text style={muted}>The assistant picks what each message needs, from the tools enabled here.</Text>
        </View>
        <Switch accessibilityLabel="Auto-select tools" value={chat.autoSelect} onValueChange={onAutoSelect} />
      </View>
      {TOOL_CATALOG.map((group) => {
        const names = group.tools.map((t) => t.name);
        const on = names.filter((n) => !off.has(n)).length;
        const expanded = open === group.category;
        return (
          <View key={group.category}>
            <View style={row}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => setOpen(expanded ? null : group.category)}
                style={[row, { flex: 1 }]}
              >
                <Text style={[title, { flex: 1 }]}>{expanded ? "▾" : "▸"} {group.category}</Text>
                <Text style={muted}>{on}/{names.length}</Text>
              </Pressable>
              <Switch accessibilityLabel={`Toggle all ${group.category} tools`} value={on === names.length} onValueChange={(v) => onToggle(names, v)} />
            </View>
            {expanded
              ? group.tools.map((tool) => (
                  <View key={tool.name} style={[row, { paddingLeft: 20 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={title}>{tool.label}</Text>
                      <Text style={muted}>{tool.blurb}</Text>
                    </View>
                    <Switch accessibilityLabel={tool.label} value={!off.has(tool.name)} onValueChange={(v) => onToggle([tool.name], v)} />
                  </View>
                ))
              : null}
          </View>
        );
      })}
    </BottomSheet>
  );
}
