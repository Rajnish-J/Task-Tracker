import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { Button } from "~/components/ui/form";
import { Choice, Section } from "~/components/ui/choice";
import { FormScroll, NumberField, TextField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiDelete, apiGet, apiPost, api } from "~/lib/api/client";
import { CORE_NUTRIENTS, DIET_OPTIONS, emptyFood, foodBody, foodFromDetail, MORE_NUTRIENTS, NUTRIENTS, validateFood, type FoodFormValues } from "~/lib/health/foods";
import { hapticDelete, hapticSave } from "~/lib/ui/haptics";
import { FOOD_BASE_UNIT_LABELS, FOOD_BASE_UNIT_VALUES, FOOD_CATEGORY_LABELS, FOOD_CATEGORY_VALUES } from "@/lib/health/constants";
import type { FoodDetail } from "~/lib/health/types";

// Create one of your own foods, or correct one (a catalog food is shared, so everyone sees the fix).
export default function FoodForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const detail = useQuery({ queryKey: ["health", "food", id], queryFn: () => apiGet<FoodDetail>(`/health/foods/${id}`), enabled: Boolean(id) });
  if (id && detail.isLoading) return <SkeletonRows />;
  if (id && (detail.isError || !detail.data)) return <ErrorState onRetry={() => void detail.refetch()} />;
  // The editor starts from the loaded food, so it mounts only once there is one.
  return <FoodEditor id={id} initial={detail.data ? foodFromDetail(detail.data) : emptyFood()} isCustom={detail.data?.isCustom ?? true} />;
}

function FoodEditor({ id, initial, isCustom }: { id?: string; initial: FoodFormValues; isCustom: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const [v, setV] = useState<FoodFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showMore, setShowMore] = useState(false);

  const set = <K extends keyof FoodFormValues>(k: K, value: FoodFormValues[K]) => { setV((x) => ({ ...x, [k]: value })); setErrors(({ [k]: _d, ...rest }) => rest); };
  const done = (message: string) => { hapticSave(); void qc.invalidateQueries({ queryKey: ["health"] }); toast({ message }); router.back(); };

  const save = useMutation({
    mutationFn: () => {
      const e = validateFood(v);
      if (Object.keys(e).length) { setErrors(e); throw new Error("Fix the highlighted fields."); }
      return id ? api(`/health/foods/${id}`, { method: "PUT", body: foodBody(v) }) : apiPost("/health/foods", foodBody(v));
    },
    onSuccess: () => done(id ? "Food updated" : "Food added"),
    onError: (e) => { if (e instanceof ApiError) setErrors(e.fieldErrors); toast({ message: e.message, tone: "error" }); },
  });

  const remove = async () => {
    if (!(await confirm({ title: "Delete this food?", message: "Meals you already logged keep their values.", confirmLabel: "Delete", destructive: true }))) return;
    try { await apiDelete(`/health/foods/${id}`); hapticDelete(); done("Food deleted"); } catch (e) { toast({ message: (e as Error).message, tone: "error" }); }
  };

  const nutrient = (k: (typeof CORE_NUTRIENTS)[number]) => (
    <NumberField key={k} label={`${NUTRIENTS[k].label} (${NUTRIENTS[k].unit}) per 100 ${v.baseUnit}`} value={v[k]} onChange={(x) => set(k, x)} error={errors[k]} />
  );

  return (
    <FormScroll>
      <Section title={id ? "Edit food" : "New food"}>
        <TextField label="Name" value={v.name} onChangeText={(x) => set("name", x)} error={errors.name} />
        <TextField label="Brand (optional)" value={v.brand} onChangeText={(x) => set("brand", x)} error={errors.brand} />
        <Choice label="Category" value={v.category} options={FOOD_CATEGORY_VALUES.map((c) => ({ value: c as string, label: FOOD_CATEGORY_LABELS[c] }))} onChange={(x) => set("category", x)} />
        <Choice label="Measured in" value={v.baseUnit} options={FOOD_BASE_UNIT_VALUES.map((u) => ({ value: u as string, label: FOOD_BASE_UNIT_LABELS[u] }))} onChange={(x) => set("baseUnit", x)} />
        <Choice label="Diet" value={v.diet} options={DIET_OPTIONS} onChange={(x) => set("diet", x)} />
        <TextField label="Also known as (comma separated)" value={v.aliases} onChangeText={(x) => set("aliases", x)} error={errors.aliases} />
      </Section>
      <Section title="One piece (optional)">
        <TextField label="Piece name, e.g. 1 roti" value={v.servingLabel} onChangeText={(x) => set("servingLabel", x)} error={errors.servings ?? errors.servingLabel} />
        <NumberField label="Weight of one piece (g)" value={v.servingAmountG} onChange={(x) => set("servingAmountG", x)} error={errors.servingSizeG} />
      </Section>
      <Section title="Nutrition per 100 g or ml">
        {CORE_NUTRIENTS.map(nutrient)}
        <Button title={showMore ? "Hide vitamins and minerals" : "More nutrients"} variant="outline" onPress={() => setShowMore(!showMore)} />
        {showMore ? MORE_NUTRIENTS.map(nutrient) : null}
      </Section>
      <Button title="Save" busy={save.isPending} onPress={() => save.mutate()} />
      {id && isCustom ? <Button title="Delete food" variant="destructive" onPress={() => void remove()} /> : null}
    </FormScroll>
  );
}
