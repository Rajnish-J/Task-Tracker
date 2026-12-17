import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { NameSheet } from "~/components/tasks/name-sheet";
import { Button } from "~/components/ui/form";
import { DataList } from "~/components/ui/list";
import { apiGet, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";
import type { TeamsOverview } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

export default function Teams() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ["teams", "overview"], queryFn: () => apiGet<TeamsOverview>("/teams") });
  const create = useApiMutation(({ name, description }: { name: string; description: string }) => apiPost("/teams", { name, description: description || undefined }), {
    onSuccess: () => { setCreating(false); void qc.invalidateQueries({ queryKey: ["teams"] }); },
  });
  const overview = q.data?.overview;

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: "Teams" }} />
      <View style={{ padding: 12, gap: 6 }}>
        <Button title="New team" disabled={overview ? !overview.canCreateTeam : true} onPress={() => setCreating(true)} />
        {overview && !overview.canCreateTeam ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>You&apos;ve reached the limit on teams you can create.</Text> : null}
        <Pressable accessibilityRole="link" onPress={() => router.push("/notifications")} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: colors.primary, fontFamily: font.medium }}>Answer team invitations in Notifications</Text>
        </Pressable>
      </View>
      <DataList
        data={overview?.teams ?? []}
        keyExtractor={(t) => t.id}
        isLoading={q.isLoading}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        onRefresh={() => void q.refetch()}
        refreshing={q.isRefetching}
        emptyTitle="No teams yet"
        emptyHint="Create a team to share projects with other people."
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/tasks/teams/[id]", params: { id: item.id } } as never)} style={{ minHeight: 60, justifyContent: "center", paddingHorizontal: 16, borderBottomWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{item.name}</Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>{item.role === "owner" ? "Owner" : "Member"} · {item.memberCount} {item.memberCount === 1 ? "member" : "members"}</Text>
          </Pressable>
        )}
      />
      <NameSheet visible={creating} title="New team" describe busy={create.isPending} error={create.error}
        onClose={() => { setCreating(false); create.reset(); }} onSubmit={(v) => create.mutate({ name: v.name, description: v.description })} />
    </View>
  );
}
