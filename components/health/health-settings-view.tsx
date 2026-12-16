"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Apple, Database, Download, LineChart, Ruler, Scale, Target, Upload, UserRound } from "lucide-react";

import { saveBodyMetric, updateHealthSettings } from "@/app/health-actions";
import {
  validateWeighIn,
  weighInToast,
  WeighInFields,
  type BodyMetricPrefill,
} from "@/components/health/body-metric-dialog";
import { ChoiceGroup } from "@/components/health/choice-group";
import { HealthSection, HealthWarning } from "@/components/health/health-section";
import { FieldMessage, HealthField, HealthForm, HealthSubmitButton, useHealthField, useHealthForm } from "@/components/health/health-form";
import { RecalculateHint, RecalculateTargetsDialog, type RecalculationPreview } from "@/components/health/recalculate-targets-dialog";
import { TargetFields } from "@/components/health/target-fields";
import { UnitInput } from "@/components/health/unit-input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DatePicker } from "@/components/ui/date-picker";
import { HEALTH_TARGET_KEYS, type HealthTargetKey } from "@/lib/health/calculations";
import {
  ACTIVITY_LEVEL_DESCRIPTIONS,
  ACTIVITY_LEVEL_LABELS,
  ACTIVITY_LEVEL_VALUES,
  HEALTH_GOAL_LABELS,
  HEALTH_GOAL_VALUES,
  HEALTH_LIMITS,
  SEX_LABELS,
  SEX_VALUES,
  UNIT_SYSTEM_LABELS,
  WEEKLY_RATE_VALUES,
  type ActivityLevel,
  type HealthGoal,
  type Sex,
} from "@/lib/health/constants";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { DEFAULT_HEALTH_SETTINGS_TAB, HEALTH_SETTINGS_TABS, type HealthSettingsTab } from "@/lib/health/settings-tabs";
import { addDaysIso } from "@/lib/health/dates";

export type HealthSettingsData = {
  today: string;
  // Changes whenever the profile is saved; remounts forms with fresh defaults.
  version: string;
  profile: {
    dateOfBirth: string | null;
    sex: Sex;
    heightCm: number;
    currentWeightKg: number | null;
    goal: HealthGoal;
    targetWeightKg: number | null;
    weeklyRateKg: number;
    activityLevel: ActivityLevel;
    unitSystem: string;
  };
  targets: Record<HealthTargetKey, number | null>;
  preview: RecalculationPreview | null;
  latest: BodyMetricPrefill | null;
  recalc: React.ComponentProps<typeof RecalculateHint> | null;
};

export function HealthSettingsView({
  data,
  initialTab,
  generalSlot,
  notificationsSlot,
}: {
  data: HealthSettingsData;
  initialTab: HealthSettingsTab;
  // The shared account and notifications sections, rendered by the server page.
  generalSlot: React.ReactNode;
  notificationsSlot: React.ReactNode;
}) {
  const { profile, targets, preview, today, version } = data;
  const floor = HEALTH_LIMITS.calorieFloor[profile.sex];
  const belowFloor = targets.calorieTarget !== null && targets.calorieTarget < floor;
  const outOfDate = preview ? HEALTH_TARGET_KEYS.some((key) => targets[key] !== preview[key]) : false;

  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = React.useState<HealthSettingsTab>(initialTab);

  function changeTab(next: HealthSettingsTab) {
    setTab(next);
    // Replace, not push: switching tabs shouldn't fill the back history.
    router.replace(next === DEFAULT_HEALTH_SETTINGS_TAB ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <div className="space-y-6">
      {data.recalc ? <RecalculateHint {...data.recalc} /> : null}

      <Tabs value={tab} onValueChange={(value) => changeTab(value as HealthSettingsTab)} className="gap-6">
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          {HEALTH_SETTINGS_TABS.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="general">{generalSlot}</TabsContent>

        <TabsContent value="appearance">
          <AppearanceSettings />
        </TabsContent>

        <TabsContent value="notifications">{notificationsSlot}</TabsContent>

        <TabsContent value="body" className="grid gap-6 xl:grid-cols-2 xl:items-start">
          <HealthSection icon={UserRound} title="Body profile" description="Used to calculate your energy needs.">
            <HealthForm key={`profile-${version}`} action={updateHealthSettings} idPrefix="settings-profile" successMessage="Profile saved" className="space-y-5">
              <input type="hidden" name="section" value="profile" />
              <DobField today={today} defaultValue={profile.dateOfBirth ?? ""} />
              <SexField defaultValue={profile.sex} />
              <HealthField name="heightCm" label="Height" hint={`${HEALTH_LIMITS.heightCm.min}–${HEALTH_LIMITS.heightCm.max} cm`}>
                {(props) => <UnitInput {...props} unit="cm" step="0.1" defaultValue={profile.heightCm} />}
              </HealthField>
              <SectionFooter />
            </HealthForm>
          </HealthSection>

          <HealthSection
            icon={Scale}
            title="Weight & measurements"
            description={
              profile.currentWeightKg === null
                ? "Log your weight to keep your targets accurate."
                : `Current weight ${profile.currentWeightKg.toFixed(1)} kg, from your latest weigh-in.`
            }
            action={
              <Button variant="ghost" size="sm" nativeButton={false} render={<Link href="/health/weight" />}>
                <LineChart />
                History
              </Button>
            }
          >
            <HealthForm
              key={`weight-${data.latest?.logDate ?? "none"}-${data.latest?.weightKg ?? ""}`}
              action={saveBodyMetric}
              idPrefix="settings-weight"
              successMessage={weighInToast}
              validate={validateWeighIn(today)}
              actionLabel="save your weight"
              className="space-y-5"
            >
              <WeighInFields today={today} latest={data.latest} logDate={today} />
              <p className="text-xs text-muted-foreground">
                One entry per day: saving a date that already has one updates it. Your current weight follows the
                latest date.
              </p>
              <SectionFooter label="Save weight" />
            </HealthForm>
          </HealthSection>
        </TabsContent>

        <TabsContent value="goal" className="grid gap-6 xl:grid-cols-2 xl:items-start">
          <HealthSection icon={Target} title="Goal" description="Changing your goal doesn't touch your targets until you recalculate.">
            <HealthForm key={`goal-${version}`} action={updateHealthSettings} idPrefix="settings-goal" successMessage="Goal saved" className="space-y-5">
              <input type="hidden" name="section" value="goal" />
              <GoalFields profile={profile} />
              <SectionFooter />
            </HealthForm>
          </HealthSection>

          <HealthSection icon={Activity} title="Activity level" description="How active a typical week is.">
            <HealthForm key={`activity-${version}`} action={updateHealthSettings} idPrefix="settings-activity" successMessage="Activity level saved" className="space-y-5">
              <input type="hidden" name="section" value="activity" />
              <ErrorAwareChoice
                name="activityLevel"
                legend="Activity level"
                columns={1}
                defaultValue={profile.activityLevel}
                options={ACTIVITY_LEVEL_VALUES.map((value) => ({
                  value,
                  label: ACTIVITY_LEVEL_LABELS[value],
                  description: ACTIVITY_LEVEL_DESCRIPTIONS[value],
                }))}
              />
              <SectionFooter />
            </HealthForm>
          </HealthSection>
        </TabsContent>

        <TabsContent value="targets">
          <HealthSection
            id="targets"
            icon={Target}
            title="Daily targets"
            description="Every dashboard and metric page compares against these."
            action={<RecalculateTargetsDialog current={targets} preview={preview} />}
          >
            <HealthForm key={`targets-${version}`} action={updateHealthSettings} idPrefix="settings-targets" successMessage="Targets saved" className="space-y-5">
              <input type="hidden" name="section" value="targets" />
              {belowFloor ? (
                <HealthWarning>
                  Your calorie target is below the safe minimum of {floor.toLocaleString("en-US")} kcal for your profile.
                  Raise it or recalculate.
                </HealthWarning>
              ) : null}
              {outOfDate && !belowFloor ? (
                <p className="text-xs text-muted-foreground">
                  Some targets differ from what your current profile calculates (shown under each field). Use
                  Recalculate to review and apply them.
                </p>
              ) : null}
              <TargetsInputs targets={targets} calculated={preview} />
              <SectionFooter label="Save targets" />
            </HealthForm>
          </HealthSection>
        </TabsContent>

        <TabsContent value="data" className="grid gap-6 xl:grid-cols-2 xl:items-start">
          <HealthSection icon={Ruler} title="Units" description="Imperial units are planned for a later release.">
            {/* Metric is the only unit system today, so there is nothing to save. */}
            <fieldset className="space-y-2">
              <legend className="sr-only">Unit system</legend>
              <label className="flex items-center gap-3 rounded-xl border border-emerald-500/60 bg-emerald-500/10 p-3 text-sm">
                <input type="radio" name="unitSystem" value="metric" checked readOnly className="accent-emerald-600" />
                {UNIT_SYSTEM_LABELS.metric}
              </label>
              <label className="flex cursor-not-allowed items-center gap-3 rounded-xl border p-3 text-sm text-muted-foreground opacity-60">
                <input type="radio" name="unitSystem" value="imperial" disabled />
                Imperial (lb, in, fl oz) · coming later
              </label>
            </fieldset>
          </HealthSection>

          <HealthSection icon={Database} title="Data" description="Your health data stays personal to your account.">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/health/settings/foods/all" />}>
                <Apple />
                Manage foods
              </Button>
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/health/settings/foods" />}>
                <Upload />
                Import foods
              </Button>
              <Button variant="outline" size="sm" nativeButton={false} render={<a href="/health/settings/export?format=json" download />}>
                <Download />
                Export all (JSON)
              </Button>
              <Button variant="outline" size="sm" nativeButton={false} render={<a href="/health/settings/export?format=csv" download />}>
                <Download />
                Weigh-ins (CSV)
              </Button>
            </div>
          </HealthSection>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SectionFooter({ label = "Save" }: { label?: string }) {
  return (
    <div className="flex justify-end border-t pt-4">
      <HealthSubmitButton size="sm">{label}</HealthSubmitButton>
    </div>
  );
}

function DobField({ today, defaultValue }: { today: string; defaultValue: string }) {
  const field = useHealthField("dateOfBirth");
  const max = `${Number(today.slice(0, 4)) - HEALTH_LIMITS.ageYears.min}${today.slice(4)}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={field.id} className="text-sm font-medium">
        Date of birth
      </label>
      <DatePicker
        id={field.id}
        name="dateOfBirth"
        defaultValue={defaultValue}
        min={addDaysIso(today, -(HEALTH_LIMITS.ageYears.max + 1) * 366)}
        max={max}
        captionLayout="dropdown"
        aria-invalid={Boolean(field.error)}
        aria-describedby={field.error ? `${field.id}-error` : undefined}
      />
      <FieldMessage id={field.id} error={field.error} />
    </div>
  );
}

function SexField({ defaultValue }: { defaultValue: Sex }) {
  return (
    <ErrorAwareChoice
      name="sex"
      legend="Sex"
      variant="pill"
      columns={3}
      defaultValue={defaultValue}
      options={SEX_VALUES.map((value) => ({ value, label: SEX_LABELS[value] }))}
    />
  );
}

// ChoiceGroup wired to the surrounding HealthForm's field errors.
function ErrorAwareChoice<V extends string>(props: Omit<React.ComponentProps<typeof ChoiceGroup<V>>, "error" | "errorId">) {
  const { errors, idPrefix } = useHealthForm();
  return <ChoiceGroup {...props} error={errors[props.name]} errorId={`${idPrefix}-${props.name}-error`} />;
}

function GoalFields({ profile }: { profile: HealthSettingsData["profile"] }) {
  const [goal, setGoal] = React.useState<HealthGoal>(profile.goal);
  return (
    <>
      <ErrorAwareChoice
        name="goal"
        legend="Goal"
        columns={3}
        value={goal}
        onValueChange={setGoal}
        options={HEALTH_GOAL_VALUES.map((value) => ({ value, label: HEALTH_GOAL_LABELS[value] }))}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <HealthField
          name="targetWeightKg"
          label={goal === "maintain" ? "Target weight (optional)" : "Target weight"}
          hint={`${HEALTH_LIMITS.targetWeightKg.min}–${HEALTH_LIMITS.targetWeightKg.max} kg`}
        >
          {(props) => (
            <UnitInput {...props} unit="kg" step="0.1" defaultValue={profile.targetWeightKg ?? ""} />
          )}
        </HealthField>
      </div>
      {goal === "maintain" ? (
        <input type="hidden" name="weeklyRateKg" value={String(profile.weeklyRateKg)} />
      ) : (
        <ErrorAwareChoice
          name="weeklyRateKg"
          legend="Weekly rate"
          variant="pill"
          columns={4}
          defaultValue={String(profile.weeklyRateKg)}
          options={WEEKLY_RATE_VALUES.map((value) => ({ value: String(value), label: `${value} kg` }))}
        />
      )}
    </>
  );
}

function TargetsInputs({
  targets,
  calculated,
}: {
  targets: Record<HealthTargetKey, number | null>;
  calculated: RecalculationPreview | null;
}) {
  const { errors, idPrefix } = useHealthForm();
  return <TargetFields idPrefix={idPrefix} defaultValues={targets} errors={errors} calculated={calculated} />;
}
