import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";

import type { CategoryKind } from "@/lib/finance/constants";

import { Card } from "~/components/finance/parts";
import { Chips } from "~/components/finance/pickers";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { buildTree, mergeTargets, reorderIds, usageText, validateEdit, validateMerge, validateNew, categoryBody, type CategoryForm } from "~/lib/finance/categories";
import type { CategoryNode } from "~/lib/finance/types";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";

type Sheet = { mode: "new"; kind: CategoryKind; parent: CategoryNode | null } | { mode: "edit"; node: CategoryNode } | { mode: "merge"; node: CategoryNode };

// Categories (create, edit, merge, reorder, archive). A merge keeps every month's totals: transactions,
// recurring rules and budgets move to the category you merge into.
export default function Categories() {
  const { colors, font } = useTheme();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const q = useQuery({ queryKey: ["finance", "categories"], queryFn: () => apiGet<CategoryNode[]>("/finance/categories") });
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [form, setForm] = useState<CategoryForm>({ name: "", icon: "" });
  const [into, setInto] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 };
  const refresh = () => qc.invalidateQueries({ queryKey: ["finance"] });
  const fail = (e: unknown, fallback: string) => {
    if (e instanceof ApiError) { setErrors(e.fieldErrors); toast({ message: e.message, tone: "error" }); } else toast({ message: fallback, tone: "error" });
  };

  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const nodes = q.data;
  const tree = buildTree(nodes, kind);

  const openSheet = (s: Sheet) => {
    setErrors({}); setInto("");
    setForm(s.mode === "edit" ? { name: s.node.name, icon: s.node.icon ?? "" } : { name: "", icon: "" });
    setSheet(s);
  };

  const save = async () => {
    if (!sheet || sheet.mode === "merge") return;
    const e = sheet.mode === "new" ? validateNew(form, sheet.kind, sheet.parent?.id) : validateEdit(sheet.node.id, form);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      if (sheet.mode === "new") await apiPost("/finance/categories", categoryBody(form, sheet.kind, sheet.parent?.id));
      else await apiPatch(`/finance/categories/${sheet.node.id}`, { name: form.name, icon: form.icon, color: sheet.node.color ?? "" });
      hapticSave();
      await refresh();
      toast({ message: sheet.mode === "new" ? "Category added" : "Category saved" });
      setSheet(null);
    } catch (err) { fail(err, "Couldn't save the category."); }
  };

  const merge = async () => {
    if (!sheet || sheet.mode !== "merge") return;
    const e = validateMerge(sheet.node.id, into);
    setErrors(e);
    if (Object.keys(e).length) return;
    const target = nodes.find((n) => n.id === into);
    if (!(await confirm({ title: `Merge ${sheet.node.name} into ${target?.name}?`, message: "Its transactions, recurring items and budgets move there, and every month's totals stay the same. This can't be undone.", confirmLabel: "Merge" }))) return;
    const run = (confirmBudgets: boolean) => apiPost("/finance/categories/merge", { fromId: sheet.node.id, intoId: into, confirmBudgets });
    try {
      try { await run(false); } catch (err) {
        if (err instanceof ApiError && err.fieldErrors.confirmBudgets) {
          if (!(await confirm({ title: "Add the budgets together?", message: err.fieldErrors.confirmBudgets, confirmLabel: "Add together" }))) return;
          await run(true);
        } else throw err;
      }
      await refresh();
      toast({ message: `Merged into ${target?.name}` });
      setSheet(null);
    } catch (err) { fail(err, "Couldn't merge the categories."); }
  };

  const archive = async (n: CategoryNode) => {
    try {
      if (n.archived) await apiDelete(`/finance/categories/${n.id}/archive`); else await apiPost(`/finance/categories/${n.id}/archive`);
      await refresh();
      toast({ message: `${n.name} ${n.archived ? "restored" : "archived"}` });
    } catch (err) { fail(err, "Couldn't change the category."); }
  };

  const remove = async (n: CategoryNode) => {
    if (!(await confirm({ title: `Delete ${n.name}?`, message: "Only a category nothing refers to can be deleted.", confirmLabel: "Delete", destructive: true }))) return;
    try { await apiDelete(`/finance/categories/${n.id}`); await refresh(); toast({ message: `${n.name} deleted` }); } catch (err) { fail(err, "Couldn't delete the category."); }
  };

  const move = async (siblings: CategoryNode[], n: CategoryNode, dir: -1 | 1) => {
    const ids = siblings.map((s) => s.id);
    const next = reorderIds(ids, n.id, dir);
    if (next.join() === ids.join()) return;
    try {
      const others = nodes.filter((x) => !ids.includes(x.id)).map((x) => x.id);
      await apiPost("/finance/categories/reorder", { orderedIds: [...next, ...others] });
      await refresh();
    } catch (err) { fail(err, "Couldn't reorder."); }
  };

  const actions = (n: CategoryNode, siblings: CategoryNode[], sub: boolean) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      <Button title="Edit" variant="outline" onPress={() => openSheet({ mode: "edit", node: n })} />
      <Button title="↑" variant="outline" disabled={siblings[0]?.id === n.id} onPress={() => void move(siblings, n, -1)} />
      <Button title="↓" variant="outline" disabled={siblings[siblings.length - 1]?.id === n.id} onPress={() => void move(siblings, n, 1)} />
      <Button title="Merge" variant="outline" disabled={mergeTargets(nodes, n).length === 0} onPress={() => openSheet({ mode: "merge", node: n })} />
      <Button title={n.archived ? "Restore" : "Archive"} variant="outline" onPress={() => void archive(n)} />
      <Button title="Delete" variant="destructive" onPress={() => void remove(n)} />
      {!sub ? <Button title="Add sub" variant="outline" onPress={() => openSheet({ mode: "new", kind: n.kind, parent: n })} /> : null}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void refresh()} />}>
      <Chips label="Kind" value={kind} options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }]} onChange={(v) => v && setKind(v)} />
      <Button title={`New ${kind} category`} onPress={() => openSheet({ mode: "new", kind, parent: null })} />
      {tree.map((n) => (
        <Card key={n.id}>
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 16, opacity: n.archived ? 0.5 : 1 }}>{n.icon ? `${n.icon} ` : ""}{n.name}{n.archived ? " (archived)" : ""}</Text>
          <Text style={muted}>{usageText(n)}</Text>
          {actions(n, tree, false)}
          {n.children.map((c) => (
            <View key={c.id} style={{ marginLeft: 12, gap: 6, borderLeftWidth: 2, borderLeftColor: colors.border, paddingLeft: 10 }}>
              <Text style={{ color: colors.foreground, fontFamily: font.medium, opacity: c.archived ? 0.5 : 1 }}>{c.name}{c.archived ? " (archived)" : ""}</Text>
              <Text style={muted}>{usageText(c)}</Text>
              {actions(c, n.children, true)}
            </View>
          ))}
        </Card>
      ))}

      <BottomSheet visible={sheet !== null} onClose={() => setSheet(null)} title={sheet?.mode === "merge" ? `Merge ${sheet.node.name}` : sheet?.mode === "edit" ? `Edit ${sheet.node.name}` : sheet?.mode === "new" ? (sheet.parent ? `New subcategory of ${sheet.parent.name}` : "New category") : undefined}>
        {sheet?.mode === "merge" ? (
          <>
            <Chips label="Merge into" value={into} options={mergeTargets(nodes, sheet.node).map((n) => ({ value: n.id, label: `${n.parentId ? "↳ " : ""}${n.name}` }))} onChange={setInto} />
            <ErrorText>{errors.intoId ?? errors.fromId}</ErrorText>
            <Button title="Merge" onPress={() => void merge()} />
          </>
        ) : sheet ? (
          <>
            <Field label="Name" value={form.name} autoCapitalize="words" onChangeText={(v) => setForm({ ...form, name: v })} error={errors.name} />
            <Field label="Emoji (optional)" value={form.icon} maxLength={16} onChangeText={(v) => setForm({ ...form, icon: v })} error={errors.icon} />
            <Button title="Save" onPress={() => void save()} />
          </>
        ) : null}
      </BottomSheet>
    </ScrollView>
  );
}
