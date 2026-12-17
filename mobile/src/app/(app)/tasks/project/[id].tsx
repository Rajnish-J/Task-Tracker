import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { NameSheet } from "~/components/tasks/name-sheet";
import { Button } from "~/components/ui/form";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";
import { spaceKey, spaceQuery } from "~/lib/space/space";
import { useSpace } from "~/lib/space/space-context";
import { applyMove, checklistProgress, dueState, moveBody, PRIORITY_LABEL } from "~/lib/tasks/board";
import type { BoardColumn, BoardTask, ProjectBoard } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

export default function ProjectBoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, font } = useTheme();
  const { teamId } = useSpace();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const key = spaceKey(teamId, "board", id);
  const [active, setActive] = useState<string | null>(null);
  const [moving, setMoving] = useState<BoardTask | null>(null);
  const [colMenu, setColMenu] = useState<BoardColumn | null>(null);
  const [colEdit, setColEdit] = useState<{ column?: BoardColumn } | null>(null);

  const q = useQuery({ queryKey: key, queryFn: () => apiGet<ProjectBoard>(`/projects/${id}`, spaceQuery(teamId)) });
  const q2 = (path: string) => (teamId ? `${path}?teamId=${teamId}` : path);
  const refresh = () => qc.invalidateQueries({ queryKey: ["space", teamId ?? "personal"] });

  const move = useApiMutation(
    ({ task, toColumnId }: { task: BoardTask; toColumnId: string }) => {
      const body = moveBody(q.data?.columns ?? [], task, toColumnId);
      return body ? apiPost(q2(`/projects/${id}/tasks/${task.id}/move`), body) : Promise.resolve(null);
    },
    {
      // Show the move straight away; a failure puts the board back.
      onMutate: async ({ task, toColumnId }) => {
        await qc.cancelQueries({ queryKey: key });
        const before = qc.getQueryData<ProjectBoard>(key);
        if (before) qc.setQueryData(key, { ...before, columns: applyMove(before.columns, task.id, toColumnId) });
        return { before };
      },
      onError: (e, _v, ctx) => { const c = ctx as { before?: ProjectBoard } | undefined; if (c?.before) qc.setQueryData(key, c.before); toast({ message: e.message, tone: "error" }); },
      onSettled: () => void refresh(),
    },
  );

  const saveColumn = useApiMutation(async ({ name }: { name: string }) => {
    const col = colEdit?.column;
    return col
      ? apiPatch(q2(`/projects/${id}/columns/${col.id}`), { name, color: col.color ?? undefined })
      : apiPost(q2(`/projects/${id}/columns`), { name });
  }, { onSuccess: () => { setColEdit(null); void refresh(); } });

  const delColumn = useApiMutation((c: BoardColumn) => apiDelete(q2(`/projects/${id}/columns/${c.id}`)), {
    onSuccess: () => { toast({ message: "Column deleted" }); void refresh(); },
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const board = q.data;
  const col = board.columns.find((c) => c.id === active) ?? board.columns[0];

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: board.name }} />
      <View style={{ paddingTop: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
          {board.columns.map((c) => {
            const on = c.id === col?.id;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setActive(c.id)}
                onLongPress={() => setColMenu(c)}
                style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent" }}
              >
                <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: font.medium }}>{c.name} · {c.tasks.length}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" accessibilityLabel="Add column" onPress={() => setColEdit({})} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14 }}>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.medium }}>+ Column</Text>
          </Pressable>
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
        {col ? (
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>Hold a column name for rename and delete</Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setColMenu(col)}><Text style={{ color: colors.mutedForeground, fontSize: 20 }}>⋯</Text></Pressable>
          </View>
        ) : null}
        {col?.tasks.length === 0 ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center", padding: 24 }}>No tasks in this column.</Text> : null}
        {col ? <Button title="Add task" variant="outline" onPress={() => router.push({ pathname: "/tasks/task", params: { projectId: id, columnId: col.id } } as never)} /> : null}
        {col?.tasks.map((t) => {
          const p = checklistProgress(t);
          const due = dueState(t.dueDate);
          return (
            <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/tasks/task", params: { projectId: id, taskId: t.id } } as never)} style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12, gap: 6 }}>
              <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{t.title}</Text>
              {t.shortDescription ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>{t.shortDescription}</Text> : null}
              <Text style={{ color: due === "overdue" ? colors.destructive : colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>
                {PRIORITY_LABEL[t.priority]}
                {t.dueDate ? ` · due ${t.dueDate.slice(0, 10)}` : ""}
                {p.total ? ` · ${p.done}/${p.total} done` : ""}
                {t.tag ? ` · #${t.tag.name}` : ""}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Move ${t.title}`} onPress={() => setMoving(t)} style={{ minHeight: 44, justifyContent: "center" }}>
                <Text style={{ color: colors.primary, fontFamily: font.medium }}>Move to…</Text>
              </Pressable>
            </Pressable>
          );
        })}
      </ScrollView>

      <BottomSheet visible={moving !== null} onClose={() => setMoving(null)} title={moving ? `Move “${moving.title}”` : undefined}>
        {board.columns.filter((c) => c.id !== moving?.columnId).map((c) => (
          <Button key={c.id} title={c.name} variant="outline" onPress={() => { if (moving) move.mutate({ task: moving, toColumnId: c.id }); setMoving(null); }} />
        ))}
      </BottomSheet>

      <BottomSheet visible={colMenu !== null} onClose={() => setColMenu(null)} title={colMenu?.name}>
        <Button title="Rename" variant="outline" onPress={() => { setColEdit({ column: colMenu ?? undefined }); setColMenu(null); }} />
        <Button title="Delete column" variant="destructive" onPress={async () => {
          const c = colMenu; setColMenu(null);
          if (c && (await confirm({ title: `Delete “${c.name}”?`, message: "Its tasks move to another column.", confirmLabel: "Delete", destructive: true }))) delColumn.mutate(c);
        }} />
      </BottomSheet>

      <NameSheet
        visible={colEdit !== null}
        title={colEdit?.column ? "Rename column" : "New column"}
        initial={colEdit?.column ? { name: colEdit.column.name } : undefined}
        busy={saveColumn.isPending}
        error={saveColumn.error}
        onClose={() => { setColEdit(null); saveColumn.reset(); }}
        onSubmit={(v) => saveColumn.mutate({ name: v.name })}
      />
    </View>
  );
}
