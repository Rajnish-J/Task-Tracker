import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";

import { Choice } from "~/components/ui/choice";
import { AreaChart, BarChart, ProgressRing } from "~/components/ui/charts";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { apiGet } from "~/lib/api/client";
import { anchorLabel, canGoForward, dashboardQuery, dayPoints, RANGE_OPTIONS, stepAnchor } from "~/lib/health/dashboard";
import type { DashboardResponse } from "~/lib/health/types";
import { toDateString } from "~/lib/ui/datetime";
import { useTheme } from "~/theme/theme";
import { MEAL_TYPE_LABELS, type HealthRange, type MealType } from "@/lib/health/constants";
import { HEALTH_RANGE_DAYS } from "@/lib/health/constants";

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export const useHealthDashboard = (range: HealthRange, anchor: string, today: string) =>
  useQuery({
    queryKey: ["health", "dashboard", range, anchor],
    queryFn: () => apiGet<DashboardResponse>("/health/dashboard", dashboardQuery(range, anchor, today)),
  });

// The dashboard: range, the ‹ › Today anchor, the cards, charts and Recent, all from one endpoint
// so the figures are the ones the web computes.
export function HealthDashboardView({ initialRange }: { initialRange: HealthRange }) {
  const { colors, font } = useTheme();
  const today = useMemo(() => toDateString(new Date()), []);
  const [range, setRange] = useState<HealthRange>(initialRange);
  const [anchor, setAnchor] = useState(today);
  const q = useHealthDashboard(range, anchor, today);
  const days = HEALTH_RANGE_DAYS[range];
  const router = useRouter();

  const text = { color: colors.foreground, fontFamily: font.medium };
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const card = { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, gap: 6 } as const;
  const nav = (dir: -1 | 1) => setAnchor(stepAnchor(anchor, today, days, dir));
  const arrow = (label: string, dir: -1 | 1, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => nav(dir)} style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : 1 }}>
      <Text style={{ ...text, fontSize: 24 }}>{dir < 0 ? "‹" : "›"}</Text>
    </Pressable>
  );

  const header = (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a log" onPress={() => router.push("/health/add")} style={{ minHeight: 48, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary }}>
        <Text style={{ color: colors.primaryForeground, fontFamily: font.medium, fontSize: 16 }}>+ Add</Text>
      </Pressable>
      <Choice label="Range" value={range} options={RANGE_OPTIONS} onChange={setRange} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {arrow("Previous period", -1, false)}
        <View style={{ alignItems: "center" }}>
          <Text style={{ ...text, fontSize: 16 }}>{q.data?.data.range.label ?? ""}</Text>
          <Text style={muted}>{q.data?.data.range.dates ?? anchorLabel(anchor, today)}</Text>
        </View>
        {arrow("Next period", 1, !canGoForward(anchor, today))}
      </View>
      {canGoForward(anchor, today) ? (
        <Pressable accessibilityRole="button" onPress={() => setAnchor(today)} style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.primary, fontFamily: font.medium }}>Today</Text>
        </Pressable>
      ) : null}
    </View>
  );

  if (q.isLoading) return <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>{header}<SkeletonRows /></ScrollView>;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const d = q.data;
  const cal = d.cards.find((c) => c.key === "calories");
  const steps = d.cards.find((c) => c.key === "steps");
  const water = d.cards.find((c) => c.key === "water");

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}>
      {header}

      {!d.data.hasLogs ? (
        <View style={card}>
          <Text style={{ ...text, fontSize: 16 }}>Nothing logged in this period</Text>
          <Text style={muted}>Meals, water, activity and weigh-ins you log will show up here.</Text>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
            {[cal, water, steps].map((c) => c?.progress ? (
              <View key={c.key} style={{ alignItems: "center", gap: 4 }}>
                <ProgressRing value={c.progress.pct} goal={100} color={colors.chart[2]} label={`${c.key} ${c.progress.label}`} />
                <Text style={muted}>{c.key[0].toUpperCase() + c.key.slice(1)}</Text>
              </View>
            ) : null)}
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {d.cards.map((c) => (
              <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={c.ariaLabel} onPress={() => router.push({ pathname: "/health/detail", params: { metric: c.key === "activity" ? "activity" : c.key } })} style={{ ...card, width: "47%" }}>
                <Text style={muted}>{c.key[0].toUpperCase() + c.key.slice(1)} · {c.caption}</Text>
                <Text style={{ color: c.tone === "bad" ? colors.destructive : colors.foreground, fontFamily: font.bold, fontSize: 22 }}>{c.value} <Text style={muted}>{c.unit}</Text></Text>
                <Text style={muted}>{c.detail}</Text>
                {c.extra ? <Text style={muted}>{c.extra}</Text> : null}
                {c.delta ? <Text style={muted}>{c.delta.direction === "up" ? "▲" : c.delta.direction === "down" ? "▼" : "–"} {c.delta.text}</Text> : null}
              </Pressable>
            ))}
          </View>

          {d.data.days.length > 1 ? (
            <>
              <Text style={{ ...text, fontSize: 16 }}>Calories per day</Text>
              <AreaChart title="Calories per day" data={dayPoints(d.data.days, "calories")} format={whole} color={colors.chart[2]} />
              <Text style={{ ...text, fontSize: 16 }}>Steps per day</Text>
              <BarChart title="Steps per day" data={dayPoints(d.data.days, "steps")} format={whole} color={colors.chart[1]} />
              <Text style={{ ...text, fontSize: 16 }}>Water per day (ml)</Text>
              <BarChart title="Water per day" data={dayPoints(d.data.days, "waterMl")} format={whole} color={colors.chart[3]} />
            </>
          ) : null}
        </>
      )}

      {d.progress.kind === "weight" ? (
        <View style={card}>
          <Text style={{ ...text, fontSize: 16 }}>Weight goal</Text>
          <Text style={muted}>
            {d.progress.currentWeightKg} kg{d.progress.targetWeightKg ? ` → ${d.progress.targetWeightKg} kg` : ""}
            {d.progress.progressPct !== null ? ` · ${Math.round(d.progress.progressPct)}%` : ""}
          </Text>
        </View>
      ) : null}

      {d.insights.some((i) => i.text) ? (
        <View style={card}>
          <Text style={{ ...text, fontSize: 16 }}>Last {d.insightWindowDays} days</Text>
          {d.insights.map((i) => (i.text ? <Text key={i.key} style={muted}>{i.label}: {i.text}</Text> : null))}
        </View>
      ) : null}

      <Text style={{ ...text, fontSize: 16 }}>Recent</Text>
      <View style={card}>
        {d.recent.meals.map((m) => (
          <Text key={m.id} style={muted}>{time(m.loggedAt)} · {MEAL_TYPE_LABELS[m.mealType as MealType] ?? m.mealType} · {m.items} items · {whole(m.calories)} kcal</Text>
        ))}
        {d.recent.water.map((w) => <Text key={w.id} style={muted}>{time(w.loggedAt)} · Water · {whole(w.amountMl)} ml</Text>)}
        {d.recent.activity.map((a) => (
          <Text key={a.id} style={muted}>{a.logDate} · {a.steps !== null ? `${whole(a.steps)} steps` : `${a.type} ${a.durationMin ?? 0} min`}</Text>
        ))}
        {d.recent.latestWeighIn ? <Text style={muted}>{d.recent.latestWeighIn.logDate} · Weigh-in · {d.recent.latestWeighIn.weightKg} kg</Text> : null}
        {!d.recent.meals.length && !d.recent.water.length && !d.recent.activity.length && !d.recent.latestWeighIn ? <Text style={muted}>No recent logs.</Text> : null}
      </View>
    </ScrollView>
  );
}
