import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { CARDS_SHOWN, dueText, taskPath, type FoundTask } from "@/lib/ai/found-tasks";
import { API_URL } from "~/lib/api/client";
import { useTheme } from "~/theme/theme";

// Tasks a search found, each opening on its board on the web app.
export function TaskCards({ tasks, total }: { tasks: FoundTask[]; total: number }) {
  const { colors, font } = useTheme();
  const [all, setAll] = useState(false);
  const small = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 } as const;
  const shown = all ? tasks : tasks.slice(0, CARDS_SHOWN);
  return (
    <View style={{ gap: 6, paddingVertical: 4 }}>
      {shown.map((task) => {
        const facts = [
          task.status,
          `${task.priority.toLowerCase()} priority`,
          task.dueDate ? `due ${dueText(task.dueDate)}` : null,
          task.project,
        ].filter(Boolean);
        return (
          <Pressable
            key={task.id}
            accessibilityRole="link"
            accessibilityLabel={`${task.title}, ${facts.join(", ")}`}
            onPress={() => void Linking.openURL(new URL(taskPath(task), API_URL).toString())}
            style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, gap: 2 }}
          >
            <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{task.title}</Text>
            <Text style={small}>{facts.join(" · ")}</Text>
          </Pressable>
        );
      })}
      {!all && tasks.length > CARDS_SHOWN ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={{ minHeight: 36, justifyContent: "center" }}>
          <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 13 }}>Show {tasks.length - CARDS_SHOWN} more</Text>
        </Pressable>
      ) : null}
      {total > tasks.length && (all || tasks.length <= CARDS_SHOWN) ? (
        <Text style={small}>And {total - tasks.length} more. Narrow the search to see them.</Text>
      ) : null}
    </View>
  );
}
