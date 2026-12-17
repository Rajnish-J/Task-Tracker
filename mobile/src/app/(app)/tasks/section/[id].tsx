import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { apiGet } from "~/lib/api/client";
import { spaceKey, spaceQuery } from "~/lib/space/space";
import { useSpace } from "~/lib/space/space-context";
import { PRIORITY_LABEL } from "~/lib/tasks/board";
import type { SectionBoard } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

// Read-only, like the web: every card in the section's projects, grouped by status lane.
export default function SectionBoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, font } = useTheme();
  const router = useRouter();
  const { teamId } = useSpace();
  const [lane, setLane] = useState<string | null>(null);
  const q = useQuery({ queryKey: spaceKey(teamId, "section-board", id), queryFn: () => apiGet<SectionBoard>(`/sections/${id}/board`, spaceQuery(teamId)) });

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const { section, lanes } = q.data;
  const current = lanes.find((l) => l.key === lane) ?? lanes[0];

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: section.name }} />
      <View style={{ flexDirection: "row", gap: 8, padding: 12 }}>
        {lanes.map((l) => {
          const on = l.key === current?.key;
          return (
            <Pressable key={l.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setLane(l.key)}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }}>
              <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: font.medium }}>{l.label} · {l.tasks.length}</Text>
            </Pressable>
          );
        })}
      </View>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {current?.tasks.length === 0 ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center", padding: 24 }}>No tasks here.</Text> : null}
        {current?.tasks.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/tasks/task", params: { projectId: t.projectId, taskId: t.id } } as never)}
            style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 }}>
            <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{t.title}</Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>
              {t.projectName} · {PRIORITY_LABEL[t.priority]}{t.dueDate ? ` · due ${t.dueDate.slice(0, 10)}` : ""}
              {t.storyTasks.length ? ` · ${t.storyTasks.filter((s) => s.isDone).length}/${t.storyTasks.length} done` : ""}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
