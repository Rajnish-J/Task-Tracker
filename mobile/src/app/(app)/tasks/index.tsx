import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { NameSheet, type NameSheetValues } from "~/components/tasks/name-sheet";
import { Button } from "~/components/ui/form";
import { DataList } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";
import { spaceKey, spaceQuery } from "~/lib/space/space";
import { useSpace } from "~/lib/space/space-context";
import { flattenTree, keepFields, parentOptions, type TreeRow } from "~/lib/tasks/tree";
import type { SectionNode, SectionProject, SectionsTree } from "~/lib/tasks/types";
import { useTheme } from "~/theme/theme";

type Target =
  | { type: "section"; mode: "create" | "edit"; node?: SectionNode }
  | { type: "project"; mode: "create" | "edit"; project?: SectionProject };

export default function Projects() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const { teamId } = useSpace();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<TreeRow | "new" | null>(null);
  const [edit, setEdit] = useState<Target | null>(null);

  const q = useQuery({
    queryKey: spaceKey(teamId, "tree"),
    queryFn: () => apiGet<SectionsTree>("/sections", spaceQuery(teamId)),
  });
  const rows = useMemo(() => (q.data ? flattenTree(q.data, collapsed) : []), [q.data, collapsed]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["space", teamId ?? "personal"] });
  const withSpace = (path: string) => (teamId ? `${path}?teamId=${teamId}` : path);

  const save = useApiMutation(async ({ target, v }: { target: Target; v: NameSheetValues }) => {
    // The update endpoints clear any field left out, so an edit sends the tag (and a project's due date) back.
    const kept = target.mode === "edit" ? keepFields(target) : {};
    const common = { name: v.name, description: v.description || undefined, ...kept };
    if (target.type === "section") {
      const body = { ...common, parentId: v.parentId ?? undefined };
      return target.mode === "create"
        ? apiPost(withSpace("/sections"), body)
        : apiPatch(withSpace(`/sections/${target.node!.id}`), body);
    }
    const body = { ...common, sectionId: v.parentId ?? undefined };
    return target.mode === "create"
      ? apiPost(withSpace("/projects"), body)
      : apiPatch(withSpace(`/projects/${target.project!.id}`), body);
  }, { onSuccess: () => { setEdit(null); void refresh(); } });

  const remove = useApiMutation(async (row: TreeRow) =>
    apiDelete(withSpace(row.kind === "section" ? `/sections/${row.node.id}` : `/projects/${row.project.id}`)),
  { onSuccess: () => { toast({ message: "Deleted" }); void refresh(); }, onError: (e) => toast({ message: e.message, tone: "error" }) });

  const onDelete = async (row: TreeRow) => {
    setMenu(null);
    const what = row.kind === "section" ? `section "${row.node.name}"` : `project "${row.project.name}"`;
    const ok = await confirm({
      title: `Delete ${what}?`,
      message: row.kind === "section" ? "Its projects are kept and move out of the section." : "Its columns and tasks are deleted too.",
      confirmLabel: "Delete", destructive: true,
    });
    if (ok) remove.mutate(row);
  };

  const sections = q.data ? parentOptions(q.data, edit?.type === "section" ? edit.node?.id : undefined) : [];
  const current = edit?.type === "section" ? edit.node : edit?.project;
  const initial = edit?.mode === "edit" && current
    ? { name: current.name, description: current.description ?? "", parentId: edit.type === "section" ? (edit.node?.parentId ?? null) : (edit.project?.sectionId ?? null) }
    : undefined;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 8, padding: 12 }}>
        <View style={{ flex: 1 }}><Button title="New section" variant="outline" onPress={() => setEdit({ type: "section", mode: "create" })} /></View>
        <View style={{ flex: 1 }}><Button title="New project" onPress={() => setEdit({ type: "project", mode: "create" })} /></View>
      </View>
      <DataList
        data={rows}
        keyExtractor={(r) => r.key}
        isLoading={q.isLoading}
        isError={q.isError}
        onRetry={() => void q.refetch()}
        onRefresh={() => void q.refetch()}
        refreshing={q.isRefetching}
        emptyTitle="No projects yet"
        emptyHint="Create a section or a project to get started."
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (item.kind === "project") router.push(`/tasks/project/${item.project.id}` as never);
              else setCollapsed((s) => { const n = new Set(s); if (!n.delete(item.node.id)) n.add(item.node.id); return n; });
            }}
            onLongPress={() => setMenu(item)}
            style={{ minHeight: 52, flexDirection: "row", alignItems: "center", paddingLeft: 16 + item.depth * 20, paddingRight: 8, borderBottomWidth: 1, borderColor: colors.border }}
          >
            <Text style={{ flex: 1, color: colors.foreground, fontFamily: item.kind === "section" ? font.bold : font.regular, fontSize: 16 }}>
              {item.kind === "section" ? `${item.open ? "▾" : "▸"} ${item.node.name}` : item.project.name}
            </Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, marginRight: 8 }}>
              {item.kind === "section" ? item.node.taskCount : item.project.taskCount}
            </Text>
            <Pressable accessibilityLabel="More actions" accessibilityRole="button" hitSlop={8} onPress={() => setMenu(item)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.mutedForeground, fontSize: 20 }}>⋯</Text>
            </Pressable>
          </Pressable>
        )}
      />

      <BottomSheet visible={menu !== null && menu !== "new"} onClose={() => setMenu(null)} title={menu && menu !== "new" ? (menu.kind === "section" ? menu.node.name : menu.project.name) : undefined}>
        {menu && menu !== "new" ? (
          <>
            <Button title="Rename / edit" variant="outline" onPress={() => {
              setEdit(menu.kind === "section" ? { type: "section", mode: "edit", node: menu.node } : { type: "project", mode: "edit", project: menu.project });
              setMenu(null);
            }} />
            {menu.kind === "section" ? (
              <Button title="Open section board" variant="outline" onPress={() => { const id = menu.node.id; setMenu(null); router.push(`/tasks/section/${id}` as never); }} />
            ) : null}
            <Button title="Delete" variant="destructive" onPress={() => void onDelete(menu)} />
          </>
        ) : null}
      </BottomSheet>

      <NameSheet
        visible={edit !== null}
        title={`${edit?.mode === "edit" ? "Edit" : "New"} ${edit?.type ?? ""}`}
        initial={initial}
        describe
        parents={edit?.type === "section" ? sections : q.data ? parentOptions(q.data) : []}
        busy={save.isPending}
        error={save.error}
        onClose={() => { setEdit(null); save.reset(); }}
        onSubmit={(v) => edit && save.mutate({ target: edit, v })}
      />
    </View>
  );
}
