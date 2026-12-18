import { useState } from "react";
import { Switch, Text, View } from "react-native";

import { modelMetaFor } from "@/lib/ai/model-catalog";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import { Section } from "~/components/ui/choice";
import { Button, ErrorText } from "~/components/ui/form";
import { useChatPreferences } from "~/lib/chat/preferences";
import { useTheme } from "~/theme/theme";

import { ModelSheet } from "./model-sheet";
import { ToolsSheet } from "./tools-sheet";

// The same settings as the chat composer, on the Settings screen.
export function ChatSettings() {
  const { colors, font } = useTheme();
  const { chat, save, toggleTools, error } = useChatPreferences();
  const [sheet, setSheet] = useState<"model" | "tools" | null>(null);
  const enabled = ALL_TOOL_NAMES.filter((name) => !chat.disabledTools.includes(name)).length;

  return (
    <Section title="AI Chat">
      <ErrorText>{error?.message}</ErrorText>
      <Button title={`Model: ${modelMetaFor(chat.model)?.label ?? chat.model}`} variant="outline" onPress={() => setSheet("model")} />
      <Button title={`Tools: ${enabled} of ${ALL_TOOL_NAMES.length} enabled`} variant="outline" onPress={() => setSheet("tools")} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
        <Text style={{ flex: 1, color: colors.foreground, fontFamily: font.medium }}>Auto-select tools</Text>
        <Switch accessibilityLabel="Auto-select tools" value={chat.autoSelect} onValueChange={(autoSelect) => save({ autoSelect })} />
      </View>
      <ModelSheet visible={sheet === "model"} onClose={() => setSheet(null)} model={chat.model} onChange={(model) => save({ model })} />
      <ToolsSheet visible={sheet === "tools"} onClose={() => setSheet(null)} chat={chat} onAutoSelect={(autoSelect) => save({ autoSelect })} onToggle={toggleTools} />
    </Section>
  );
}
