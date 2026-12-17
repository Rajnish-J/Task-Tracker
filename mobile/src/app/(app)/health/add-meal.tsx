import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { LogWhen } from "~/components/health/log-when";
import { Button, ErrorText } from "~/components/ui/form";
import { Choice, Section } from "~/components/ui/choice";
import { FormScroll, NumberField, TextField } from "~/components/ui/inputs";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiGet, apiPost } from "~/lib/api/client";
import { mealCalories, mealPayload, rowCalories, rowFor, rowsFromMeal, unitOptions, type MealRow } from "~/lib/health/add";
import { hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";
import { useTheme } from "~/theme/theme";
import { addDaysIso } from "@/lib/health/dates";
import { defaultMealType, MEAL_TYPE_LABELS, MEAL_TYPE_ORDER, type MealType } from "@/lib/health/constants";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import type { MealForEdit } from "@/lib/health/nutrition";

function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export default function AddMeal() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const today = useMemo(() => toDateString(new Date()), []);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [mealType, setMealType] = useState<MealType>(() => defaultMealType(new Date().getHours()));
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<MealRow[]>([]);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const q = useDebounced(search.trim());

  const found = useQuery({ queryKey: ["health", "food-search", q], queryFn: () => apiGet<FoodSearchResult[]>("/health/foods/search", { q }), enabled: q.length >= 2 });
  const recent = useQuery({ queryKey: ["health", "foods-recent"], queryFn: () => apiGet<FoodSearchResult[]>("/health/foods/recent", { limit: 8 }) });

  const addFood = (f: FoodSearchResult) => { setRows((r) => [...r, rowFor(f)]); setSearch(""); setErrors({}); };
  const patch = (key: string, p: Partial<MealRow>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x)));

  const repeatLast = async () => {
    try {
      const last = await apiGet<MealForEdit | null>("/health/meals/last", { mealType });
      if (!last) return toast({ message: `No earlier ${MEAL_TYPE_LABELS[mealType].toLowerCase()} to repeat.` });
      const { rows: from, skipped } = rowsFromMeal(last);
      setRows(from);
      if (skipped) toast({ message: `${skipped} item(s) are no longer in the catalog and were left out.` });
    } catch (e) { toast({ message: (e as Error).message, tone: "error" }); }
  };

  const repeatYesterday = async () => {
    const body = { fromDate: addDaysIso(date, -1), toDate: date };
    try {
      let r = await apiPost<{ status: string; mealCount?: number; existingMeals?: number }>("/health/meals/repeat", body);
      if (r.status === "needs_confirm") {
        if (!(await confirm({ title: "Add to a day that has meals?", message: `${date} already has ${r.existingMeals} meal(s). Copy yesterday's meals as well?`, confirmLabel: "Copy" }))) return;
        r = await apiPost("/health/meals/repeat", { ...body, confirm: true });
      }
      hapticSave();
      void qc.invalidateQueries({ queryKey: ["health"] });
      toast({ message: `Copied ${r.mealCount ?? 0} meal(s) from yesterday` });
      router.back();
    } catch (e) { toast({ message: (e as Error).message, tone: "error" }); }
  };

  const save = useMutation({
    mutationFn: () => apiPost<{ duplicate: boolean; entryCount: number }>("/health/meals", mealPayload({ logDate: date, time, mealType, notes, rows })),
    onSuccess: (r) => {
      hapticSave();
      void qc.invalidateQueries({ queryKey: ["health"] });
      toast({ message: r.duplicate ? "That meal was already saved." : `Meal saved (${r.entryCount} item${r.entryCount === 1 ? "" : "s"})` });
      router.back();
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(e.fieldErrors);
      toast({ message: e.message, tone: "error" });
    },
  });

  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const results = q.length >= 2 ? (found.data ?? []) : (recent.data ?? []);

  return (
    <FormScroll>
      <Section title="When">
        <Choice label="Meal" value={mealType} options={MEAL_TYPE_ORDER.map((m) => ({ value: m, label: MEAL_TYPE_LABELS[m] }))} onChange={setMealType} />
        <LogWhen date={date} time={time} today={today} onDate={setDate} onTime={setTime} errors={errors} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Button title="Repeat last meal" variant="outline" onPress={() => void repeatLast()} /></View>
          <View style={{ flex: 1 }}><Button title="Repeat yesterday" variant="outline" onPress={() => void repeatYesterday()} /></View>
        </View>
      </Section>

      <Section title="Foods">
        {rows.map((r) => (
          <View key={r.key} style={{ gap: 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 15 }}>{r.food.name}{r.food.brand ? ` · ${r.food.brand}` : ""}</Text>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
              <View style={{ flex: 1 }}><NumberField label="Quantity" value={r.quantity} onChange={(v) => patch(r.key, { quantity: v })} /></View>
              <View style={{ flex: 1 }}><Choice label="Unit" value={r.unit} options={unitOptions(r.food).map((u) => ({ value: u, label: u }))} onChange={(u) => patch(r.key, { unit: u })} /></View>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={muted}>{rowCalories(r) === null ? "Check the quantity" : `${rowCalories(r)} kcal`}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${r.food.name}`} onPress={() => setRows((x) => x.filter((y) => y.key !== r.key))} style={{ minHeight: 48, justifyContent: "center" }}>
                <Text style={{ color: colors.destructive, fontFamily: font.medium }}>Remove</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {rows.length ? <Text style={{ color: colors.foreground, fontFamily: font.bold }}>Total {mealCalories(rows)} kcal</Text> : <Text style={muted}>Search below, or pick a recent food, to add it.</Text>}
        <ErrorText>{errors.entries}</ErrorText>

        <TextField label="Search foods" value={search} onChangeText={setSearch} placeholder="e.g. roti, paneer" />
        {q.length < 2 ? <Text style={muted}>Recent foods</Text> : found.isLoading ? <Text style={muted}>Searching…</Text> : null}
        {results.map((f) => (
          <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Add ${f.name}, ${Math.round(f.calories)} kcal per 100 ${f.baseUnit}`} onPress={() => addFood(f)} style={{ minHeight: 48, justifyContent: "center", paddingVertical: 6 }}>
            <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{f.name}{f.isCustom ? " (mine)" : ""}</Text>
            <Text style={muted}>{f.brand ? `${f.brand} · ` : ""}{Math.round(f.calories)} kcal / 100 {f.baseUnit}</Text>
          </Pressable>
        ))}
        {q.length >= 2 && !found.isLoading && results.length === 0 ? <Text style={muted}>No foods found.</Text> : null}
      </Section>

      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={500} />
      <Button title="Save meal" busy={save.isPending} disabled={rows.length === 0} onPress={() => save.mutate()} />
    </FormScroll>
  );
}
