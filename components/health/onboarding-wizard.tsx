"use client";

import * as React from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { saveOnboarding } from "@/app/health-actions";
import { ChoiceGroup } from "@/components/health/choice-group";
import { FieldMessage } from "@/components/health/health-form";
import { TargetFields } from "@/components/health/target-fields";
import { UnitInput } from "@/components/health/unit-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import {
  calculateHealthTargets,
  HEALTH_TARGET_KEYS,
  HealthCalculationError,
  type HealthTargetKey,
  type TargetCalculation,
} from "@/lib/health/calculations";
import {
  ACTIVITY_LEVEL_DESCRIPTIONS,
  ACTIVITY_LEVEL_LABELS,
  ACTIVITY_LEVEL_VALUES,
  HEALTH_GOAL_LABELS,
  HEALTH_GOAL_VALUES,
  HEALTH_LIMITS,
  SEX_LABELS,
  SEX_VALUES,
  WEEKLY_RATE_VALUES,
  type ActivityLevel,
  type HealthGoal,
  type Sex,
} from "@/lib/health/constants";
import { addDaysIso } from "@/lib/health/dates";
import {
  aboutYouSchema,
  activityStepSchema,
  goalStepSchema,
  goalWeightIssue,
  ONBOARDING_STEP_FIELDS,
  targetsSchemaFor,
  toFieldErrors,
  type FieldErrors,
  type OnboardingStep,
} from "@/lib/health/validation";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

const STEPS: { key: OnboardingStep; title: string; description: string }[] = [
  { key: "about", title: "About you", description: "These set your baseline energy needs." },
  { key: "goal", title: "Your goal", description: "Where you want your weight to go, and how fast." },
  { key: "activity", title: "Activity", description: "How active a typical week is for you." },
  { key: "targets", title: "Daily targets", description: "Calculated from your answers. Adjust any of them." },
];

const GOAL_DESCRIPTIONS: Record<HealthGoal, string> = {
  lose: "Eat a little under your energy needs.",
  maintain: "Stay around your current weight.",
  gain: "Eat a little over your energy needs.",
};

type Values = {
  dateOfBirth: string;
  sex: Sex | "";
  heightCm: string;
  currentWeightKg: string;
  goal: HealthGoal | "";
  targetWeightKg: string;
  weeklyRateKg: string;
  activityLevel: ActivityLevel | "";
} & Record<HealthTargetKey, string>;

export type OnboardingInitialProfile = {
  dateOfBirth: string | null;
  sex: string;
  heightCm: number;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  goal: string;
  weeklyRateKg: number;
  activityLevel: string;
} | null;

const str = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

function initialValues(profile: OnboardingInitialProfile): Values {
  const targets = Object.fromEntries(HEALTH_TARGET_KEYS.map((key) => [key, ""])) as Record<HealthTargetKey, string>;
  return {
    dateOfBirth: profile?.dateOfBirth ?? "",
    sex: (profile?.sex as Sex) ?? "",
    heightCm: str(profile?.heightCm),
    currentWeightKg: str(profile?.currentWeightKg),
    goal: (profile?.goal as HealthGoal) ?? "",
    targetWeightKg: str(profile?.targetWeightKg),
    weeklyRateKg: str(profile?.weeklyRateKg ?? 0.5),
    activityLevel: (profile?.activityLevel as ActivityLevel) ?? "",
    ...targets,
  };
}

function stepOfField(field: string): number {
  const index = STEPS.findIndex((step) => (ONBOARDING_STEP_FIELDS[step.key] as readonly string[]).includes(field));
  return index === -1 ? STEPS.length - 1 : index;
}

// Four-step first-run wizard. Progress lives in client state (a refresh
// restarts it); nothing is saved until Finish, which creates the profile and
// today's weigh-in in one transaction.
export function OnboardingWizard({ today, profile }: { today: string; profile: OnboardingInitialProfile }) {
  const [step, setStep] = React.useState(0);
  const [values, setValues] = React.useState<Values>(() => initialValues(profile));
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [targetsTouched, setTargetsTouched] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const firstRender = React.useRef(true);

  React.useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key as string];
      return next;
    });
  };

  const calculation = React.useMemo<TargetCalculation | null>(() => {
    if (!values.sex || !values.goal || !values.activityLevel) return null;
    try {
      return calculateHealthTargets(
        {
          dateOfBirth: values.dateOfBirth || null,
          sex: values.sex,
          heightCm: Number(values.heightCm),
          currentWeightKg: values.currentWeightKg ? Number(values.currentWeightKg) : null,
          targetWeightKg: values.targetWeightKg ? Number(values.targetWeightKg) : null,
          activityLevel: values.activityLevel,
          goal: values.goal,
          weeklyRateKg: Number(values.weeklyRateKg) || 0,
        },
        today,
      );
    } catch (error) {
      if (error instanceof HealthCalculationError) return null;
      throw error;
    }
  }, [values, today]);

  const resetTargets = React.useCallback(() => {
    if (!calculation) return;
    setValues((current) => ({
      ...current,
      ...(Object.fromEntries(HEALTH_TARGET_KEYS.map((key) => [key, String(calculation[key])])) as Record<
        HealthTargetKey,
        string
      >),
    }));
    setErrors({});
    setTargetsTouched(false);
  }, [calculation]);

  function validateStep(index: number): FieldErrors {
    const key = STEPS[index].key;
    if (key === "about") {
      const result = aboutYouSchema(today).safeParse(values);
      return result.success ? {} : toFieldErrors(result.error);
    }
    if (key === "goal") {
      const result = goalStepSchema.safeParse(values);
      if (!result.success) return toFieldErrors(result.error);
      const issue = goalWeightIssue(
        result.data.goal,
        Number(values.currentWeightKg),
        result.data.targetWeightKg as number | null,
      );
      return issue ? { targetWeightKg: issue } : {};
    }
    if (key === "activity") {
      const result = activityStepSchema.safeParse(values);
      return result.success ? {} : toFieldErrors(result.error);
    }
    const result = targetsSchemaFor((values.sex || "other") as Sex).safeParse(values);
    return result.success ? {} : toFieldErrors(result.error);
  }

  function goNext() {
    const stepErrors = validateStep(step);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) {
      focusFirstError(stepErrors);
      return;
    }
    const next = step + 1;
    // Fill targets from the calculation the first time, and again whenever
    // the user hasn't edited them by hand.
    if (STEPS[next]?.key === "targets" && !targetsTouched) resetTargets();
    setStep(next);
  }

  function focusFirstError(stepErrors: FieldErrors) {
    const first = Object.keys(stepErrors)[0];
    if (!first) return;
    requestAnimationFrame(() => {
      const element =
        document.getElementById(`onboarding-${first}`) ??
        document.querySelector<HTMLElement>(`[name="${first}"]`);
      element?.focus();
    });
  }

  function submit() {
    const stepErrors = validateStep(step);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) {
      focusFirstError(stepErrors);
      return;
    }
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value);
    startTransition(async () => {
      try {
        const result = await saveOnboarding(formData);
        if (result && !result.ok) {
          setErrors(result.fieldErrors);
          const firstField = Object.keys(result.fieldErrors)[0];
          if (firstField) setStep(stepOfField(firstField));
          toast.error(result.message);
        }
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("Couldn't save your profile. Please try again.");
      }
    });
  }

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;
  const dobMin = addDaysIso(today, -(HEALTH_LIMITS.ageYears.max + 1) * 366);
  const dobMax = `${Number(today.slice(0, 4)) - HEALTH_LIMITS.ageYears.min}${today.slice(4)}`;

  return (
    <div className="space-y-6">
      <ol className="grid grid-cols-4 gap-2" aria-label="Setup progress">
        {STEPS.map((item, index) => {
          const done = index < step;
          const active = index === step;
          return (
            <li key={item.key} aria-current={active ? "step" : undefined} className="space-y-1.5">
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-colors",
                  done || active ? "bg-gradient-to-r from-emerald-500 to-teal-500" : "bg-muted",
                )}
              />
              <span
                className={cn(
                  "flex items-center gap-1 text-xs",
                  active ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {done ? <Check className="size-3 text-emerald-600 dark:text-emerald-400" /> : null}
                <span className="hidden sm:inline">{item.title}</span>
                <span className="sm:hidden">{index + 1}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <Card className="bg-card/80 backdrop-blur">
        <CardContent className="p-5 md:p-7">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (isLast) submit();
              else goNext();
            }}
            className="space-y-6"
          >
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Step {step + 1} of {STEPS.length}
              </p>
              <h2 ref={headingRef} tabIndex={-1} className="mt-1 text-xl font-semibold tracking-tight outline-none">
                {current.title}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>
            </div>

            {current.key === "about" ? (
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="onboarding-dateOfBirth" className="text-sm font-medium">
                    Date of birth
                  </label>
                  <DatePicker
                    id="onboarding-dateOfBirth"
                    name="dateOfBirth"
                    value={values.dateOfBirth}
                    onValueChange={(value) => set("dateOfBirth", value)}
                    min={dobMin}
                    max={dobMax}
                    captionLayout="dropdown"
                    placeholder="Pick your date of birth"
                    aria-invalid={Boolean(errors.dateOfBirth)}
                    aria-describedby={errors.dateOfBirth ? "onboarding-dateOfBirth-error" : "onboarding-dateOfBirth-hint"}
                  />
                  <FieldMessage
                    id="onboarding-dateOfBirth"
                    error={errors.dateOfBirth}
                    hint="Stored as a date so your targets stay right as you age."
                  />
                </div>
                <ChoiceGroup
                  className="sm:col-span-2"
                  name="sex"
                  legend="Sex"
                  variant="pill"
                  columns={3}
                  options={SEX_VALUES.map((value) => ({ value, label: SEX_LABELS[value] }))}
                  value={values.sex || undefined}
                  onValueChange={(value) => set("sex", value)}
                  error={errors.sex}
                  errorId="onboarding-sex-error"
                />
                <NumberField
                  name="heightCm"
                  label="Height"
                  unit="cm"
                  value={values.heightCm}
                  onChange={(value) => set("heightCm", value)}
                  error={errors.heightCm}
                  hint={`${HEALTH_LIMITS.heightCm.min}–${HEALTH_LIMITS.heightCm.max} cm`}
                  step="0.1"
                />
                <NumberField
                  name="currentWeightKg"
                  label="Current weight"
                  unit="kg"
                  value={values.currentWeightKg}
                  onChange={(value) => set("currentWeightKg", value)}
                  error={errors.currentWeightKg}
                  hint={`${HEALTH_LIMITS.weightKg.min}–${HEALTH_LIMITS.weightKg.max} kg, saved as today's weigh-in`}
                  step="0.1"
                />
              </div>
            ) : null}

            {current.key === "goal" ? (
              <div className="space-y-5">
                <ChoiceGroup
                  name="goal"
                  legend="Goal"
                  columns={3}
                  options={HEALTH_GOAL_VALUES.map((value) => ({
                    value,
                    label: HEALTH_GOAL_LABELS[value],
                    description: GOAL_DESCRIPTIONS[value],
                  }))}
                  value={values.goal || undefined}
                  onValueChange={(value) => set("goal", value)}
                  error={errors.goal}
                  errorId="onboarding-goal-error"
                />
                <div className="grid gap-5 sm:grid-cols-2">
                  <NumberField
                    name="targetWeightKg"
                    label={values.goal === "maintain" ? "Target weight (optional)" : "Target weight"}
                    unit="kg"
                    value={values.targetWeightKg}
                    onChange={(value) => set("targetWeightKg", value)}
                    error={errors.targetWeightKg}
                    hint={
                      values.goal === "maintain"
                        ? "Shown for reference; it doesn't change your calories."
                        : `${HEALTH_LIMITS.targetWeightKg.min}–${HEALTH_LIMITS.targetWeightKg.max} kg`
                    }
                    step="0.1"
                  />
                </div>
                {values.goal !== "maintain" ? (
                  <ChoiceGroup
                    name="weeklyRateKg"
                    legend="Weekly rate"
                    variant="pill"
                    columns={4}
                    options={WEEKLY_RATE_VALUES.map((value) => ({ value: String(value), label: `${value} kg` }))}
                    value={values.weeklyRateKg || undefined}
                    onValueChange={(value) => set("weeklyRateKg", value)}
                    error={errors.weeklyRateKg}
                    errorId="onboarding-weeklyRateKg-error"
                  />
                ) : null}
              </div>
            ) : null}

            {current.key === "activity" ? (
              <ChoiceGroup
                name="activityLevel"
                legend="Activity level"
                options={ACTIVITY_LEVEL_VALUES.map((value) => ({
                  value,
                  label: ACTIVITY_LEVEL_LABELS[value],
                  description: ACTIVITY_LEVEL_DESCRIPTIONS[value],
                }))}
                value={values.activityLevel || undefined}
                onValueChange={(value) => set("activityLevel", value)}
                error={errors.activityLevel}
                errorId="onboarding-activityLevel-error"
              />
            ) : null}

            {current.key === "targets" ? (
              <div className="space-y-5">
                {calculation ? (
                  <dl className="grid grid-cols-3 gap-3 rounded-xl border bg-muted/40 p-4 text-center">
                    <Stat label="BMR" value={`${calculation.bmr.toLocaleString("en-US")} kcal`} />
                    <Stat label="Daily burn (TDEE)" value={`${calculation.tdee.toLocaleString("en-US")} kcal`} />
                    <Stat
                      label="Goal adjustment"
                      value={`${calculation.goalDeltaKcal > 0 ? "+" : calculation.goalDeltaKcal < 0 ? "−" : ""}${Math.abs(calculation.goalDeltaKcal).toLocaleString("en-US")} kcal`}
                    />
                  </dl>
                ) : null}
                {calculation?.clampedToFloor ? (
                  <Notice>
                    Your plan would go below a safe minimum, so calories are set to{" "}
                    {HEALTH_LIMITS.calorieFloor[(values.sex || "other") as Sex].toLocaleString("en-US")} kcal. A
                    slower weekly rate gets you closer to your plan.
                  </Notice>
                ) : null}
                {calculation?.exceedsDisplayCap ? (
                  <Notice>
                    This calorie target is unusually high. Double-check your weight and activity level.
                  </Notice>
                ) : null}
                <TargetFields
                  idPrefix="onboarding"
                  values={values}
                  onChange={(key, value) => {
                    set(key, value);
                    setTargetsTouched(true);
                  }}
                  errors={errors}
                  calculated={calculation}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    You can change these any time in Settings.
                  </p>
                  <Button type="button" variant="ghost" size="sm" onClick={resetTargets} disabled={!calculation}>
                    <RotateCcw />
                    Recalculate
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 border-t pt-5">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setErrors({});
                  setStep((value) => Math.max(0, value - 1));
                }}
                disabled={step === 0 || pending}
              >
                <ArrowLeft />
                Back
              </Button>
              <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
                {isLast ? (pending ? "Saving..." : "Finish") : "Next"}
                {isLast ? <Check /> : <ArrowRight />}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function NumberField({
  name,
  label,
  value,
  onChange,
  error,
  hint,
  step,
  unit,
}: {
  name: string;
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  step?: string;
}) {
  const id = `onboarding-${name}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <UnitInput
        id={id}
        name={name}
        unit={unit}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
      />
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
