import { useState, type ComponentRef, type Ref } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { modelMetaFor } from "@/lib/ai/model-catalog";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import { useChatPreferences } from "~/lib/chat/preferences";
import { useTheme } from "~/theme/theme";

import { ModelSheet } from "./model-sheet";
import { ToolsSheet } from "./tools-sheet";

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const { colors, font } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, flexShrink: 1 }}
    >
      <Text numberOfLines={1} style={{ color: on === false ? colors.mutedForeground : colors.foreground, fontFamily: font.medium, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Composer({ draft, onDraft, onSend, onStop, isStreaming, disabled, inputRef }: {
  draft: string; onDraft: (v: string) => void; onSend: () => void; onStop: () => void;
  isStreaming: boolean; disabled?: boolean; inputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const { colors, font } = useTheme();
  const { chat, save, toggleTools, error } = useChatPreferences();
  const [sheet, setSheet] = useState<"model" | "tools" | null>(null);
  const enabled = ALL_TOOL_NAMES.filter((n) => !chat.disabledTools.includes(n)).length;
  const blocked = !isStreaming && (!draft.trim() || disabled);

  return (
    <View style={{ gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
      {error ? <Text style={{ color: colors.destructive, fontFamily: font.regular, fontSize: 12 }}>{error.message}</Text> : null}
      <TextInput
        ref={inputRef}
        value={draft}
        onChangeText={onDraft}
        multiline
        placeholder="Ask about your workspace…"
        placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Message"
        style={{ borderWidth: 1, borderColor: colors.input, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48, maxHeight: 160, color: colors.foreground, fontFamily: font.regular, fontSize: 16 }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Chip label="Auto" on={chat.autoSelect} onPress={() => save({ autoSelect: !chat.autoSelect })} />
        <Chip label={`Tools ${enabled}`} onPress={() => setSheet("tools")} />
        <Chip label={modelMetaFor(chat.model)?.label ?? "Model"} onPress={() => setSheet("model")} />
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isStreaming ? "Stop generating" : "Send message"}
          disabled={blocked}
          onPress={isStreaming ? onStop : onSend}
          style={{ minWidth: 64, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: colors.primary, opacity: blocked ? 0.5 : 1 }}
        >
          <Text style={{ color: colors.primaryForeground, fontFamily: font.bold }}>{isStreaming ? "Stop" : "Send"}</Text>
        </Pressable>
      </View>
      <ModelSheet visible={sheet === "model"} onClose={() => setSheet(null)} model={chat.model} onChange={(model) => save({ model })} />
      <ToolsSheet visible={sheet === "tools"} onClose={() => setSheet(null)} chat={chat} onAutoSelect={(autoSelect) => save({ autoSelect })} onToggle={toggleTools} />
    </View>
  );
}
