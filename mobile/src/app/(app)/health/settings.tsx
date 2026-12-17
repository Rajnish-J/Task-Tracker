import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Share, Text } from "react-native";

import { Button } from "~/components/ui/form";
import { Choice, Section } from "~/components/ui/choice";
import { DateField } from "~/components/ui/date-field";
import { FormScroll, NumberField } from "~/components/ui/inputs";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useOverlays } from "~/components/ui/overlays";
import { api, ApiError, apiGet, apiPost, apiText } from "~/lib/api/client";
import { EXPORT_FORMATS, exportFileName, sectionBody, settingsFromProfile, validateSection, type SettingsValues } from "~/lib/health/settings";
import { useHealthProfile } from "~/lib/health/use-profile";
import { hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";
import { useTheme } from "~/theme/theme";
import { HEALTH_TARGET_KEYS } from "@/lib/health/calculations";
import {
  ACTIVITY_LEVEL_LABELS, ACTIVITY_LEVEL_VALUES, HEALTH_GOAL_LABELS, HEALTH_GOAL_VALUES, SEX_LABELS, SEX_VALUES, UNIT_SYSTEM_LABELS, WEEKLY_RATE_VALUES,
} from "@/lib/health/constants";
import type { HealthSettingsSection } from "@/lib/health/validation";

const TARGET_LABELS: Record<(typeof HEALTH_TARGET_KEYS)[number], string> = {
  calorieTarget: "Calories (kcal)", proteinTargetG: "Protein (g)", carbTargetG: "Carbs (g)", fatTargetG: "Fat (g)",
  fiberTargetG: "Fibre (g)", sugarLimitG: "Sugar limit (g)", waterTargetMl: "Water (ml)", stepTarget: "Steps",
};

export default function HealthSettings() {
  const q = useHealthProfile();
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data?.profile) return <ErrorState onRetry={() => void q.refetch()} />;
  return <Editor initial={settingsFromProfile(q.data.profile)} />;
}

function Editor({ initial }: { initial: SettingsValues }) {
  const { colors, font } = useTheme();
  const qc = useQueryClient();
  const { toast, confirm } = useOverlays();
  const today = useMemo(() => toDateString(new Date()), []);
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [format, setFormat] = useState<"json" | "csv">("json");
  const set = <K extends keyof SettingsValues>(k: K, x: SettingsValues[K]) => { setV((p) => ({ ...p, [k]: x })); setErrors(({ [k]: _d, ...rest }) => rest); };
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };

  const saveSection = async (section: HealthSettingsSection) => {
    const e = validateSection(section, v, today);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(section);
    try {
      await api("/health/settings", { method: "PATCH", body: sectionBody(section, v) });
      hapticSave();
      void qc.invalidateQueries({ queryKey: ["health"] });
      toast({ message: "Saved" });
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fieldErrors);
      toast({ message: (err as Error).message, tone: "error" });
    } finally { setBusy(null); }
  };

  const recalc = async () => {
    try {
      const r = await apiGet<{ preview: Record<string, number> | null }>("/health/targets");
      if (!r.preview) return toast({ message: "Targets can't be calculated from this profile yet." });
      const p = r.preview;
      const lines = HEALTH_TARGET_KEYS.map((k) => `${TARGET_LABELS[k]}: ${v[k]} → ${p[k]}`).join("\n");
      if (!(await confirm({ title: "Recalculate targets?", message: lines, confirmLabel: "Replace" }))) return;
      const next = await apiPost<Record<string, number>>("/health/targets/recalculate");
      setV((x) => ({ ...x, ...Object.fromEntries(HEALTH_TARGET_KEYS.map((k) => [k, String(next[k])])) }));
      hapticSave();
      void qc.invalidateQueries({ queryKey: ["health"] });
      toast({ message: "Targets recalculated" });
    } catch (err) { toast({ message: (err as Error).message, tone: "error" }); }
  };

  // The server builds the file; the share sheet lets the person save or send it.
  const exportData = async () => {
    setBusy("export");
    try {
      const body = await apiText("/health/export", { format });
      await Share.share({ title: exportFileName(format, today), message: body });
    } catch (err) { toast({ message: (err as Error).message, tone: "error" }); } finally { setBusy(null); }
  };

  const save = (section: HealthSettingsSection) => <Button title="Save" busy={busy === section} onPress={() => void saveSection(section)} />;

  return (
    <FormScroll>
      <Section title="Profile">
        <DateField label="Date of birth" value={v.dateOfBirth} onChange={(x) => set("dateOfBirth", x)} max={today} error={errors.dateOfBirth} />
        <Choice label="Sex" value={v.sex} options={SEX_VALUES.map((s) => ({ value: s as string, label: SEX_LABELS[s] }))} onChange={(x) => set("sex", x)} />
        <NumberField label="Height (cm)" value={v.heightCm} onChange={(x) => set("heightCm", x)} error={errors.heightCm} />
        {save("profile")}
      </Section>
      <Section title="Goal">
        <Choice label="Goal" value={v.goal} options={HEALTH_GOAL_VALUES.map((g) => ({ value: g as string, label: HEALTH_GOAL_LABELS[g] }))} onChange={(x) => set("goal", x)} />
        <NumberField label="Target weight (kg)" value={v.targetWeightKg} onChange={(x) => set("targetWeightKg", x)} error={errors.targetWeightKg} />
        {v.goal !== "maintain" ? <Choice label="Weekly rate" value={v.weeklyRateKg} options={WEEKLY_RATE_VALUES.map((r) => ({ value: String(r), label: `${r} kg` }))} onChange={(x) => set("weeklyRateKg", x)} /> : null}
        {save("goal")}
      </Section>
      <Section title="Activity">
        <Choice label="Activity level" value={v.activityLevel} options={ACTIVITY_LEVEL_VALUES.map((a) => ({ value: a as string, label: ACTIVITY_LEVEL_LABELS[a] }))} onChange={(x) => set("activityLevel", x)} />
        {save("activity")}
      </Section>
      <Section title="Daily targets">
        {HEALTH_TARGET_KEYS.map((k) => <NumberField key={k} integer label={TARGET_LABELS[k]} value={v[k]} onChange={(x) => set(k, x)} error={errors[k]} />)}
        {save("targets")}
        <Button title="Recalculate from my profile" variant="outline" onPress={() => void recalc()} />
      </Section>
      <Section title="Units">
        <Text style={muted}>{UNIT_SYSTEM_LABELS.metric}</Text>
      </Section>
      <Section title="Export">
        <Text style={muted}>Download your health data to keep or move it.</Text>
        <Choice label="What to export" value={format} options={EXPORT_FORMATS.map((f) => ({ ...f }))} onChange={setFormat} />
        <Button title="Export" variant="outline" busy={busy === "export"} onPress={() => void exportData()} />
      </Section>
    </FormScroll>
  );
}
