import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { Button, ErrorText } from "~/components/ui/form";
import { Choice, Section } from "~/components/ui/choice";
import { DateField } from "~/components/ui/date-field";
import { FormScroll, NumberField } from "~/components/ui/inputs";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiPost } from "~/lib/api/client";
import { calculate, emptyValues, STEPS, stepOfField, targetValues, validateStep, type OnboardingValues } from "~/lib/health/onboarding";
import { hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";
import {
  ACTIVITY_LEVEL_LABELS, ACTIVITY_LEVEL_VALUES, HEALTH_GOAL_LABELS, HEALTH_GOAL_VALUES, SEX_LABELS, SEX_VALUES, WEEKLY_RATE_VALUES,
} from "@/lib/health/constants";
import { HEALTH_TARGET_KEYS } from "@/lib/health/calculations";
import type { FieldErrors } from "@/lib/health/validation";
import { useTheme } from "~/theme/theme";

const TARGET_LABELS: Record<(typeof HEALTH_TARGET_KEYS)[number], string> = {
  calorieTarget: "Calories (kcal)", proteinTargetG: "Protein (g)", carbTargetG: "Carbs (g)", fatTargetG: "Fat (g)",
  fiberTargetG: "Fibre (g)", sugarLimitG: "Sugar limit (g)", waterTargetMl: "Water (ml)", stepTarget: "Steps",
};

// Four steps; nothing is saved until Finish, which creates the profile and today's weigh-in.
export default function Onboarding() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const today = useMemo(() => toDateString(new Date()), []);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<OnboardingValues>(emptyValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const calc = useMemo(() => calculate(values, today), [values, today]);
  const set = <K extends keyof OnboardingValues>(key: K, value: OnboardingValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors(({ [key as string]: _drop, ...rest }) => rest);
  };
  const recalc = () => {
    if (!calc) return;
    setValues((v) => ({ ...v, ...targetValues(calc) }));
    setErrors({});
    setTouched(false);
  };

  const next = () => {
    const e = validateStep(step, values, today);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (STEPS[step + 1]?.key === "targets" && !touched && calc) setValues((v) => ({ ...v, ...targetValues(calc) }));
    setStep(step + 1);
  };

  const finish = async () => {
    const e = validateStep(step, values, today);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await apiPost("/health/onboarding", values);
      hapticSave();
      await qc.invalidateQueries({ queryKey: ["health"] });
      router.replace("/health");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        const first = Object.keys(err.fieldErrors)[0];
        if (first) setStep(stepOfField(first));
        toast({ message: err.message, tone: "error" });
      } else toast({ message: "Couldn't save your profile. Please try again.", tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const cur = STEPS[step];
  const last = step === STEPS.length - 1;
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 14 };

  return (
    <FormScroll>
      <View accessibilityRole="progressbar" accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`} style={{ flexDirection: "row", gap: 6 }}>
        {STEPS.map((s, i) => (
          <View key={s.key} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= step ? colors.primary : colors.border }} />
        ))}
      </View>
      <View>
        <Text style={{ ...muted, textTransform: "uppercase" }}>Step {step + 1} of {STEPS.length}</Text>
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>{cur.title}</Text>
        <Text style={muted}>{cur.description}</Text>
      </View>

      {cur.key === "about" ? (
        <Section title="About you">
          <DateField label="Date of birth" value={values.dateOfBirth} onChange={(v) => set("dateOfBirth", v)} max={today} error={errors.dateOfBirth} />
          <Choice label="Sex" value={values.sex} options={SEX_VALUES.map((v) => ({ value: v, label: SEX_LABELS[v] }))} onChange={(v) => set("sex", v)} />
          <ErrorText>{errors.sex}</ErrorText>
          <NumberField label="Height (cm)" value={values.heightCm} onChange={(v) => set("heightCm", v)} error={errors.heightCm} />
          <NumberField label="Current weight (kg)" value={values.currentWeightKg} onChange={(v) => set("currentWeightKg", v)} error={errors.currentWeightKg} />
        </Section>
      ) : null}

      {cur.key === "goal" ? (
        <Section title="Your goal">
          <Choice label="Goal" value={values.goal} options={HEALTH_GOAL_VALUES.map((v) => ({ value: v, label: HEALTH_GOAL_LABELS[v] }))} onChange={(v) => set("goal", v)} />
          <ErrorText>{errors.goal}</ErrorText>
          <NumberField
            label={values.goal === "maintain" ? "Target weight (kg, optional)" : "Target weight (kg)"}
            value={values.targetWeightKg} onChange={(v) => set("targetWeightKg", v)} error={errors.targetWeightKg}
          />
          {values.goal && values.goal !== "maintain" ? (
            <Choice
              label="Weekly rate" value={values.weeklyRateKg}
              options={WEEKLY_RATE_VALUES.map((v) => ({ value: String(v), label: `${v} kg` }))} onChange={(v) => set("weeklyRateKg", v)}
            />
          ) : null}
          <ErrorText>{errors.weeklyRateKg}</ErrorText>
        </Section>
      ) : null}

      {cur.key === "activity" ? (
        <Section title="Activity level">
          <Choice label="Activity level" value={values.activityLevel} options={ACTIVITY_LEVEL_VALUES.map((v) => ({ value: v, label: ACTIVITY_LEVEL_LABELS[v] }))} onChange={(v) => set("activityLevel", v)} />
          <ErrorText>{errors.activityLevel}</ErrorText>
        </Section>
      ) : null}

      {cur.key === "targets" ? (
        <Section title="Daily targets">
          {calc ? (
            <Text style={muted}>
              BMR {calc.bmr.toLocaleString("en-US")} kcal · Daily burn {calc.tdee.toLocaleString("en-US")} kcal · Goal {calc.goalDeltaKcal > 0 ? "+" : ""}{calc.goalDeltaKcal.toLocaleString("en-US")} kcal
            </Text>
          ) : null}
          {calc?.clampedToFloor ? <ErrorText>Your plan would go below a safe minimum, so calories are raised to it. A slower weekly rate gets you closer to your plan.</ErrorText> : null}
          {calc?.exceedsDisplayCap ? <ErrorText>This calorie target is unusually high. Double-check your weight and activity level.</ErrorText> : null}
          {HEALTH_TARGET_KEYS.map((k) => (
            <NumberField key={k} integer label={TARGET_LABELS[k]} value={values[k]} error={errors[k]} onChange={(v) => { set(k, v); setTouched(true); }} />
          ))}
          <Button title="Recalculate" variant="outline" onPress={recalc} disabled={!calc} />
          <Text style={muted}>You can change these any time in Settings.</Text>
        </Section>
      ) : null}

      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Button title="Back" variant="outline" disabled={step === 0 || busy} onPress={() => { setErrors({}); setStep(step - 1); }} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title={last ? "Finish" : "Next"} busy={busy} onPress={last ? finish : next} />
        </View>
      </View>
    </FormScroll>
  );
}
