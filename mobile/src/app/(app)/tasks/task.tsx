import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { DateField } from "~/components/ui/date-field";
import { Choice } from "~/components/ui/choice";
import { Button, ErrorText } from "~/components/ui/form";
import { FormScroll, SelectField, TextField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";
import { spaceKey, spaceQuery } from "~/lib/space/space";
import { useSpace } from "~/lib/space/space-context";
import { PRIORITIES, PRIORITY_LABEL } from "~/lib/tasks/board";
import { toTaskBody, type TaskForm } from "~/lib/tasks/task-form";
import type { BoardTask, Priority, ProjectBoard, Tag } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

// Create (no taskId) or edit a task. Params: projectId, taskId?, columnId? (the column a new task starts in).
export default function TaskSheet() {
  const { projectId, taskId, columnId } = useLocalSearchParams<{ projectId: string; taskId?: string; columnId?: string }>();
  const { teamId } = useSpace();
  const q = useQuery({
    queryKey: spaceKey(teamId, "board", projectId),
    queryFn: () => apiGet<ProjectBoard>(`/projects/${projectId}`, spaceQuery(teamId)),
  });
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const task = taskId ? q.data.columns.flatMap((c) => c.tasks).find((t) => t.id === taskId) : undefined;
  if (taskId && !task) return <ErrorState message="This task no longer exists." onRetry={() => void q.refetch()} />;
  return <TaskForm board={q.data} task={task} startColumn={columnId ?? q.data.columns[0]?.id ?? ""} />;
}

function TaskForm({ board, task, startColumn }: { board: ProjectBoard; task?: BoardTask; startColumn: string }) {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { teamId } = useSpace();
  const { toast, confirm } = useOverlays();
  const withSpace = (p: string) => (teamId ? `${p}?teamId=${teamId}` : p);
  const base = `/projects/${board.id}/tasks`;
  const refresh = () => qc.invalidateQueries({ queryKey: ["space", teamId ?? "personal"] });

  const [f, setF] = useState<TaskForm>({
    title: task?.title ?? "", shortDescription: task?.shortDescription ?? "", description: task?.description ?? "", notes: task?.notes ?? "", referenceUrl: task?.referenceUrl ?? "", priority: task?.priority ?? "MEDIUM",
    dueDate: task?.dueDate?.slice(0, 10) ?? "", columnId: task?.columnId ?? startColumn, tagId: task?.tag?.id ?? "", newTag: "",
  });
  const [item, setItem] = useState("");
  const set = <K extends keyof TaskForm>(k: K, v: TaskForm[K]) => setF((s) => ({ ...s, [k]: v }));

  const tags = useQuery({ queryKey: spaceKey(teamId, "tags"), queryFn: () => apiGet<{ tags: Tag[] }>("/tags", spaceQuery(teamId)) });

  const save = useApiMutation(
    () => (task ? apiPatch(withSpace(`${base}/${task.id}`), toTaskBody(f)) : apiPost(withSpace(base), toTaskBody(f))),
    { onSuccess: () => { void refresh(); router.back(); } },
  );
  const del = useApiMutation(() => apiDelete(withSpace(`${base}/${task!.id}`)), {
    onSuccess: () => { toast({ message: "Task deleted" }); void refresh(); router.back(); },
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });
  const story = useApiMutation(
    (a: { op: "add"; title: string } | { op: "toggle"; id: string; isDone: boolean } | { op: "delete"; id: string }) => {
      const p = `${base}/${task!.id}/story-tasks`;
      if (a.op === "add") return apiPost(withSpace(p), { title: a.title, priority: "MEDIUM" });
      if (a.op === "toggle") return apiPatch(withSpace(`${p}/${a.id}`), { isDone: a.isDone });
      return apiDelete(withSpace(`${p}/${a.id}`));
    },
    { onSuccess: () => { setItem(""); void refresh(); }, onError: (e) => toast({ message: e.message, tone: "error" }) },
  );

  const err = save.error?.fieldErrors ?? {};
  const live = task ? board.columns.flatMap((c) => c.tasks).find((t) => t.id === task.id) ?? task : undefined;

  return (
    <FormScroll>
      <Stack.Screen options={{ title: task ? "Edit task" : "New task" }} />
      <TextField label="Title" value={f.title} onChangeText={(v) => set("title", v)} error={err.title} maxLength={120} />
      <TextField label="Short description" value={f.shortDescription} onChangeText={(v) => set("shortDescription", v)} maxLength={160} error={err.shortDescription} />
      <TextField label="Description" value={f.description} onChangeText={(v) => set("description", v)} multiline maxLength={600} error={err.description} />
      <TextField label="Notes" value={f.notes} onChangeText={(v) => set("notes", v)} multiline maxLength={1200} error={err.notes} />
      <TextField label="Reference link" value={f.referenceUrl} onChangeText={(v) => set("referenceUrl", v)} error={err.referenceUrl} />
      <Choice<Priority> label="Priority" value={f.priority} options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))} onChange={(v) => set("priority", v)} />
      <SelectField label="Column" value={f.columnId} options={board.columns.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => set("columnId", v)} />
      <DateField label="Due date" value={f.dueDate} onChange={(v) => set("dueDate", v)} placeholder="No due date" error={err.dueDate} />
      {f.dueDate ? <Button title="Clear due date" variant="outline" onPress={() => set("dueDate", "")} /> : null}
      <SelectField label="Tag" value={f.tagId} options={[{ value: "", label: "No tag" }, ...(tags.data?.tags ?? []).map((t) => ({ value: t.id, label: t.name }))]} onChange={(v) => setF((s) => ({ ...s, tagId: v, newTag: "" }))} />
      <TextField label="Or a new tag" value={f.newTag} onChangeText={(v) => setF((s) => ({ ...s, newTag: v, tagId: v ? "" : s.tagId }))} maxLength={40} error={err.tagName} />

      {save.error && !Object.keys(err).length ? <ErrorText>{save.error.message}</ErrorText> : null}
      <Button title={task ? "Save changes" : "Create task"} busy={save.isPending} onPress={() => save.mutate()} />

      {task && live ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 16 }}>Checklist</Text>
          {live.storyTasks.map((s) => (
            <View key={s.id} style={{ flexDirection: "row", alignItems: "center", minHeight: 48, gap: 8 }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: s.isDone }}
                accessibilityLabel={s.title}
                onPress={() => story.mutate({ op: "toggle", id: s.id, isDone: !s.isDone })}
                style={{ flex: 1, minHeight: 48, justifyContent: "center" }}
              >
                <Text style={{ color: s.isDone ? colors.mutedForeground : colors.foreground, fontFamily: font.regular, textDecorationLine: s.isDone ? "line-through" : "none" }}>
                  {s.isDone ? "☑" : "☐"} {s.title}
                </Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${s.title}`} onPress={() => story.mutate({ op: "delete", id: s.id })} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: colors.destructive, fontSize: 18 }}>✕</Text>
              </Pressable>
            </View>
          ))}
          <TextField label="Add an item" value={item} onChangeText={setItem} maxLength={120} />
          <Button title="Add item" variant="outline" busy={story.isPending} disabled={item.trim().length < 2} onPress={() => story.mutate({ op: "add", title: item.trim() })} />
          <Button title="Delete task" variant="destructive" onPress={async () => {
            if (await confirm({ title: "Delete this task?", message: "Its checklist is deleted too.", confirmLabel: "Delete", destructive: true })) del.mutate();
          }} />
        </View>
      ) : null}
    </FormScroll>
  );
}
