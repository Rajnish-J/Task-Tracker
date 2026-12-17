import { useQuery } from "@tanstack/react-query";
import { RefreshControl, ScrollView, Text, View } from "react-native";

import { DonutChart } from "~/components/ui/charts";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { apiGet } from "~/lib/api/client";
import { useSpace } from "~/lib/space/space-context";
import { spaceKey, spaceQuery } from "~/lib/space/space";
import { dashboardKpis, percent } from "~/lib/tasks/dashboard";
import type { DashboardResponse } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

export function useDashboard() {
  const { teamId } = useSpace();
  return useQuery({
    queryKey: spaceKey(teamId, "dashboard"),
    queryFn: () => apiGet<DashboardResponse>("/dashboard", spaceQuery(teamId)),
  });
}

export default function Dashboard() {
  const { colors, font } = useTheme();
  const q = useDashboard();
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const d = q.data.dashboard;
  const text = { color: colors.foreground, fontFamily: font.medium };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 16 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {dashboardKpis(d).map((k) => (
          <View key={k.key} style={{ width: "47%", backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14 }}>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>{k.label}</Text>
            <Text style={{ color: k.tone === "danger" && k.value > 0 ? colors.destructive : colors.foreground, fontFamily: font.bold, fontSize: 26 }}>{k.value}</Text>
          </View>
        ))}
      </View>

      <Text style={{ ...text, fontSize: 16 }}>Priority</Text>
      <DonutChart
        title="Tasks by priority"
        data={d.priorityBreakdown.map((p) => ({ label: p.priority, value: p.count }))}
        colors={colors.chart}
        centerLabel={String(d.totalTasks)}
      />

      <Text style={{ ...text, fontSize: 16 }}>Checklist items</Text>
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>
        {d.storyTasksDone} of {d.totalStoryTasks} done ({percent(d.storyTasksDone, d.totalStoryTasks)}%)
      </Text>

      <Text style={{ ...text, fontSize: 16 }}>Projects</Text>
      {d.projects.length === 0 ? (
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>No projects yet.</Text>
      ) : (
        d.projects.map((p) => (
          <View key={p.id} style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, backgroundColor: colors.card }}>
            <Text style={{ ...text, fontSize: 15 }}>{p.name}</Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>
              {p.taskCount} tasks · {p.inProgress} in progress · {p.done} done ({percent(p.done, p.taskCount)}%)
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}
