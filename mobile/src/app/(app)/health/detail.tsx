import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

import { AreaChart, BarChart } from "~/components/ui/charts";
import { Button } from "~/components/ui/form";
import { Choice } from "~/components/ui/choice";
import { NumberField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { apiDelete, apiGet, apiPatch, apiPost } from "~/lib/api/client";
import { anchorLabel, canGoForward, RANGE_OPTIONS, stepAnchor } from "~/lib/health/dashboard";
import { detailEntries, detailMeta, detailSeries, detailSummary, entryPaths, type DetailEntry } from "~/lib/health/detail";
import { hapticDelete, hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";
import { useTheme } from "~/theme/theme";
import { HEALTH_RANGE_DAYS, type HealthRange } from "@/lib/health/constants";

type Detail = Record<string, any>;

// One screen for every metric: calories, macros, micronutrients, water, steps, workouts and weight.
export default function HealthDetail() {
  const { metric = "calories" } = useLocalSearchParams<{ metric: string }>();
  const meta = detailMeta(metric);
  const { colors, font } = useTheme();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const today = useMemo(() => toDateString(new Date()), []);
  const [range, setRange] = useState<HealthRange>("7d");
  const [anchor, setAnchor] = useState(today);
  const [editing, setEditing] = useState<DetailEntry | null>(null);
  const [value, setValue] = useState("");

  const q = useQuery({
    queryKey: ["health", "detail", metric, range, anchor],
    queryFn: () => apiGet<Detail>(`/health/detail/${metric}`, { range, date: anchor < today ? anchor : undefined }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["health"] });

  const remove = async (e: DetailEntry) => {
    const paths = entryPaths(e.kind);
    if (!paths.restore && !(await confirm({ title: "Delete this weigh-in?", confirmLabel: "Delete", destructive: true }))) return;
    try {
      const r = await apiDelete<{ undoToken?: string }>(`${paths.base}/${e.id}`);
      hapticDelete();
      void refresh();
      const token = r?.undoToken;
      toast({
        message: "Deleted",
        undo: token && paths.restore ? { run: async () => { await apiPost(paths.restore!, { undoToken: token }); void refresh(); } } : undefined,
      });
    } catch (err) { toast({ message: (err as Error).message, tone: "error" }); }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      const v = Number(value);
      if (editing.kind === "food") await apiPatch(`/health/entries/${editing.id}`, { quantity: v, unit: editing.unit, mealType: editing.mealType });
      else await apiPatch(`/health/water/${editing.id}`, { amountMl: v });
    },
    onSuccess: () => { hapticSave(); setEditing(null); void refresh(); toast({ message: "Saved" }); },
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });

  if (!meta) return <ErrorState onRetry={() => undefined} />;
  const text = { color: colors.foreground, fontFamily: font.medium };
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const d = q.data;
  const series = d ? detailSeries(metric, d) : [];
  const entries = d ? detailEntries(metric, d) : [];
  const step = (dir: -1 | 1) => setAnchor(stepAnchor(anchor, today, HEALTH_RANGE_DAYS[range], dir));
  const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}>
        <Text accessibilityRole="header" style={{ ...text, fontSize: 22, fontFamily: font.bold }}>{meta.label}</Text>
        <Choice label="Range" value={range} options={RANGE_OPTIONS} onChange={setRange} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous period" onPress={() => step(-1)} style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}><Text style={{ ...text, fontSize: 24 }}>‹</Text></Pressable>
          <Text style={text}>{d?.view?.label ?? anchorLabel(anchor, today)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next period" disabled={!canGoForward(anchor, today)} onPress={() => step(1)} style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", opacity: canGoForward(anchor, today) ? 1 : 0.3 }}><Text style={{ ...text, fontSize: 24 }}>›</Text></Pressable>
        </View>

        {q.isLoading ? <SkeletonRows /> : q.isError || !d ? <ErrorState onRetry={() => void q.refetch()} /> : (
          <>
            {detailSummary(metric, d).map((l) => <Text key={l} style={muted}>{l}</Text>)}
            {series.length > 1 ? (
              metric === "weight" || metric === "calories"
                ? <AreaChart title={`${meta.label} per day`} data={series} format={fmt} color={colors.chart[2]} />
                : <BarChart title={`${meta.label} per day`} data={series} format={fmt} color={colors.chart[2]} />
            ) : null}

            {metric === "micros" ? d.coverage.rows.map((r: Detail) => (
              <View key={r.key} accessible accessibilityLabel={`${r.label}: ${Math.round(r.pct)} percent of the daily reference, ${r.status}`} style={{ gap: 2, paddingVertical: 4 }}>
                <Text style={text}>{r.label}</Text>
                <Text style={muted}>{fmt(r.dailyAverage)} of {fmt(r.rda)} {r.unit}/day · {Math.round(r.pct)}% · {String(r.status).replace("_", " ")}</Text>
                {r.sources?.length ? <Text style={muted}>From {r.sources.map((s: Detail) => s.foodName ?? s.name).join(", ")}</Text> : null}
              </View>
            )) : null}

            {metric === "nutrition" ? null : entries.length === 0 && metric !== "micros" ? <Text style={muted}>Nothing logged in this period.</Text> : null}
            {entries.map((e) => (
              <View key={e.id} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, backgroundColor: colors.card, gap: 4 }}>
                <Text style={text}>{e.title}</Text>
                <Text style={muted}>{e.subtitle}</Text>
                <View style={{ flexDirection: "row", gap: 16 }}>
                  {e.kind === "food" || e.kind === "water" ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${e.title}`} onPress={() => { setEditing(e); setValue(String(e.quantity ?? "")); }} style={{ minHeight: 48, justifyContent: "center" }}>
                      <Text style={{ color: colors.primary, fontFamily: font.medium }}>Edit</Text>
                    </Pressable>
                  ) : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${e.title}`} onPress={() => void remove(e)} style={{ minHeight: 48, justifyContent: "center" }}>
                    <Text style={{ color: colors.destructive, fontFamily: font.medium }}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <BottomSheet visible={editing !== null} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.title}` : undefined}>
        <NumberField label={editing?.kind === "water" ? "Amount (ml)" : `Quantity (${editing?.unit ?? ""})`} integer={editing?.kind === "water"} value={value} onChange={setValue} />
        <Button title="Save" busy={save.isPending} onPress={() => save.mutate()} />
      </BottomSheet>
    </>
  );
}
