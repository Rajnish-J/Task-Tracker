import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { NameSheet } from "~/components/tasks/name-sheet";
import { Button } from "~/components/ui/form";
import { FormScroll, TextField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";
import { ALL_PROJECTS, PAIRS, pairKey, permissionLabel, teamWideGrants } from "~/lib/tasks/permissions";
import type { TeamDetail, TeamUser } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const [editing, setEditing] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [search, setSearch] = useState("");
  const [perm, setPerm] = useState<string | null>(null);

  const q = useQuery({ queryKey: ["teams", id], queryFn: () => apiGet<TeamDetail>(`/teams/${id}`) });
  const found = useQuery({
    queryKey: ["teams", id, "search", search],
    queryFn: () => apiGet<{ users: TeamUser[] }>("/users/search", { q: search.trim(), teamId: id }),
    enabled: inviting && search.trim().length > 0,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["teams"] });
  const fail = (e: Error) => toast({ message: e.message, tone: "error" });

  const edit = useApiMutation(({ name, description }: { name: string; description: string }) => apiPatch(`/teams/${id}`, { name, description: description || undefined, color: q.data?.color ?? undefined, icon: q.data?.icon ?? undefined }), { onSuccess: () => { setEditing(false); void refresh(); } });
  const invite = useApiMutation((inviteeId: string) => apiPost(`/teams/${id}/invitations`, { inviteeId }), { onSuccess: () => { toast({ message: "Invitation sent" }); setInviting(false); setSearch(""); void refresh(); }, onError: fail });
  const cancel = useApiMutation((invId: string) => apiDelete(`/teams/${id}/invitations/${invId}`), { onSuccess: () => void refresh(), onError: fail });
  const remove = useApiMutation((userId: string) => apiDelete(`/teams/${id}/members/${userId}`), { onSuccess: () => void refresh(), onError: fail });
  const leave = useApiMutation(() => apiPost(`/teams/${id}/leave`), { onSuccess: () => { void refresh(); router.back(); }, onError: fail });
  const del = useApiMutation(() => apiDelete(`/teams/${id}`), { onSuccess: () => { void refresh(); router.back(); }, onError: fail });
  const grant = useApiMutation(
    ({ userId, pair, on }: { userId: string; pair: (typeof PAIRS)[number]; on: boolean }) =>
      apiPost(`/teams/${id}/permissions/${on ? "grant" : "revoke"}`, { userIds: [userId], pairs: [pair] }),
    { onSuccess: () => void refresh(), onError: fail },
  );

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const team = q.data;
  const owner = team.role === "owner";
  const heading = { color: colors.foreground, fontFamily: font.bold, fontSize: 16 } as const;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 } as const;
  const permUser = team.members.find((m) => m.user.id === perm);

  return (
    <FormScroll>
      <Stack.Screen options={{ title: team.name }} />
      {team.description ? <Text style={muted}>{team.description}</Text> : null}
      {owner ? <Button title="Edit team" variant="outline" onPress={() => setEditing(true)} /> : null}

      <Text style={heading}>Members</Text>
      {team.members.map((m) => (
        <View key={m.id} style={{ minHeight: 56, gap: 2 }}>
          <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{m.user.name}{m.user.id === team.currentUserId ? " (you)" : ""} · {m.role}</Text>
          <Text style={muted}>{m.user.email}</Text>
          {owner && m.role !== "owner" ? (
            <View style={{ flexDirection: "row", gap: 16 }}>
              <Pressable accessibilityRole="button" onPress={() => setPerm(m.user.id)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.primary, fontFamily: font.medium }}>Permissions</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={async () => { if (await confirm({ title: `Remove ${m.user.name}?`, confirmLabel: "Remove", destructive: true })) remove.mutate(m.user.id); }} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.destructive, fontFamily: font.medium }}>Remove</Text></Pressable>
            </View>
          ) : null}
        </View>
      ))}

      {owner ? (
        <>
          <Text style={heading}>Pending invitations</Text>
          {team.pendingInvitations.length === 0 ? <Text style={muted}>None.</Text> : null}
          {team.pendingInvitations.map((i) => (
            <View key={i.id} style={{ flexDirection: "row", alignItems: "center", minHeight: 48 }}>
              <Text style={{ flex: 1, color: colors.foreground, fontFamily: font.regular }}>{i.invitee.name} · {i.invitee.email}</Text>
              <Pressable accessibilityRole="button" onPress={() => cancel.mutate(i.id)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.destructive, fontFamily: font.medium }}>Cancel</Text></Pressable>
            </View>
          ))}
          <Button title="Invite someone" onPress={() => setInviting(true)} />
          <Button title="Delete team" variant="destructive" onPress={async () => { if (await confirm({ title: `Delete “${team.name}”?`, message: "Its projects and tasks are deleted for everyone.", confirmLabel: "Delete", destructive: true })) del.mutate(); }} />
        </>
      ) : (
        <Button title="Leave team" variant="destructive" onPress={async () => { if (await confirm({ title: `Leave “${team.name}”?`, confirmLabel: "Leave", destructive: true })) leave.mutate(); }} />
      )}

      <NameSheet visible={editing} title="Edit team" describe initial={{ name: team.name, description: team.description ?? "" }} busy={edit.isPending} error={edit.error}
        onClose={() => { setEditing(false); edit.reset(); }} onSubmit={(v) => edit.mutate({ name: v.name, description: v.description })} />

      <BottomSheet visible={inviting} onClose={() => setInviting(false)} title="Invite someone">
        <TextField label="Name or email" value={search} onChangeText={setSearch} />
        {(found.data?.users ?? []).map((u) => (
          <Button key={u.id} title={`${u.name} · ${u.email}`} variant="outline" busy={invite.isPending} onPress={() => invite.mutate(u.id)} />
        ))}
        {found.data && found.data.users.length === 0 ? <Text style={muted}>No one found.</Text> : null}
      </BottomSheet>

      <BottomSheet visible={perm !== null} onClose={() => setPerm(null)} title={permUser ? `${permUser.user.name} · all projects` : undefined}>
        {PAIRS.map((p) => {
          const on = perm ? teamWideGrants(team.memberPermissions, perm).has(pairKey(p)) : false;
          return (
            <Pressable key={pairKey(p)} accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={() => perm && grant.mutate({ userId: perm, pair: p, on: !on })} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: colors.foreground, fontFamily: font.regular, fontSize: 16 }}>{permissionLabel(p)}</Text>
              <Text style={{ color: on ? colors.primary : colors.mutedForeground, fontFamily: font.bold }}>{on ? "Allowed" : "Off"}</Text>
            </Pressable>
          );
        })}
        <Text style={muted}>Applies to every project ({ALL_PROJECTS}). Per-project access is set on the web.</Text>
      </BottomSheet>
    </FormScroll>
  );
}
