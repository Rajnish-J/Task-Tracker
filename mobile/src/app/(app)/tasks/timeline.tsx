import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, SectionList, Text } from "react-native";

import { EmptyState, ErrorState, SkeletonRows } from "~/components/ui/list";
import { apiGet } from "~/lib/api/client";
import { spaceKey, spaceQuery } from "~/lib/space/space";
import { useSpace } from "~/lib/space/space-context";
import { PRIORITY_LABEL } from "~/lib/tasks/board";
import { timelineWeeks } from "~/lib/tasks/timeline";
import type { TimelineResponse } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

// A phone-sized timeline: the same tasks as the web, in a list grouped by week.
export default function Timeline() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const { teamId } = useSpace();
  const q = useQuery({ queryKey: spaceKey(teamId, "timeline"), queryFn: () => apiGet<TimelineResponse>("/timeline", spaceQuery(teamId)) });
  const weeks = useMemo(() => timelineWeeks(q.data?.projects ?? []), [q.data]);

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (weeks.length === 0) return <EmptyState title="No tasks yet" hint="Tasks show here by the week they are due." />;

  return (
    <SectionList
      sections={weeks.map((w) => ({ title: w.label, data: w.items }))}
      keyExtractor={(i) => i.id}
      onRefresh={() => void q.refetch()}
      refreshing={q.isRefetching}
      stickySectionHeadersEnabled
      renderSectionHeader={({ section }) => (
        <Text style={{ backgroundColor: colors.background, color: colors.mutedForeground, fontFamily: font.bold, paddingHorizontal: 16, paddingVertical: 8 }}>{section.title}</Text>
      )}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/tasks/task", params: { projectId: item.projectId, taskId: item.id } } as never)}
          style={{ minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.border }}
        >
          <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{item.title}</Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>
            {item.projectName} · {item.columnName} · {PRIORITY_LABEL[item.priority]}{item.due ? ` · due ${item.due}` : ""}
          </Text>
        </Pressable>
      )}
    />
  );
}
