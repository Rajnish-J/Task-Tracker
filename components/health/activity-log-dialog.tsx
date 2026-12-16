"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Flame, Footprints, Plus, RotateCcw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { addActivity, updateActivity } from "@/app/health-actions";
import { ChoiceGroup } from "@/components/health/choice-group";
import { UnitInput } from "@/components/health/unit-input";
import { currentTimeOfDay, LogTimeField, logTimeIssue, logTimeToSend } from "@/components/health/log-time-field";
import { DialogBackButton } from "@/components/health/dialog-back-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import {
  activityFields,
  checkActivityConsistency,
  describeActivity,
  describeFields,
  incompatibleFields,
  suggestDistanceKm,
  type ActivityEntryRow,
  type ActivityFieldKey,
} from "@/lib/health/activity";
import { autoCaloriesBurned, wasEstimatedFromSteps, type BurnWeight } from "@/lib/health/calculations";
import {
  ACTIVITY_TYPE_LABELS,
  ACTIVITY_TYPE_VALUES,
  HEALTH_LIMITS,
  INTENSITY_LABELS,
  INTENSITY_VALUES,
  isActivityType,
  type ActivityType,
  type Intensity,
} from "@/lib/health/constants";
import { formatIsoDate, timeOfDayIn } from "@/lib/health/dates";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { activityLogSchema, toFieldErrors, type FieldErrors } from "@/lib/health/validation";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// Log a walk's steps or a workout (spec 7 HT-ACT-01). One form for both: the
// fields follow the chosen type (steps for walking/jogging/running; a required
// duration and an intensity for workouts; no distance for gym or yoga).
// Switching to a type that doesn't use a filled field asks before clearing it.
// The add provider (spec 9) opens it for `?add=activity` (and the older
// `?add=steps` / `?add=workout`) and every "Add steps" / "Add workout" button.

const ACTIVITY = HEALTH_LIMITS.activity;

// "+ Add workout" opens on the type last saved from it (HT-ACT-04) and, from
// spec 9 HT-ADD-04, that workout's duration and intensity, kept on this
// device only. A convenience: nothing requires it.
const LAST_WORKOUT_TYPE_KEY = "health:last-workout-type";
const LAST_WORKOUT_KEY = "health:last-workout";

type LastWorkout = { type: ActivityType; durationMin: string; intensity: Intensity };

function readLastWorkout(): LastWorkout | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(window.localStorage.getItem(LAST_WORKOUT_KEY) ?? "null") as Partial<LastWorkout> | null;
    if (saved && isActivityType(saved.type)) {
      return {
        type: saved.type,
        durationMin: typeof saved.durationMin === "string" && /^\d{1,4}$/.test(saved.durationMin) ? saved.durationMin : "",
        intensity: (INTENSITY_VALUES as readonly unknown[]).includes(saved.intensity) ? (saved.intensity as Intensity) : "moderate",
      };
    }
    // Saved before the duration was remembered: the type alone.
    const type = window.localStorage.getItem(LAST_WORKOUT_TYPE_KEY);
    return isActivityType(type) ? { type, durationMin: "", intensity: "moderate" } : null;
  } catch {
    return null;
  }
}

function rememberWorkout(state: FormState) {
  if (!state.type) return;
  try {
    const saved: LastWorkout = { type: state.type, durationMin: state.durationMin.trim(), intensity: state.intensity };
    window.localStorage.setItem(LAST_WORKOUT_KEY, JSON.stringify(saved));
    window.localStorage.setItem(LAST_WORKOUT_TYPE_KEY, state.type);
  } catch {
    // Storage may be unavailable (private mode); the default is fine.
  }
}

export type ActivityDialogMode = "steps" | "workout";

type FormState = {
  type: ActivityType | null;
  logDate: string;
  // "HH:mm", or "" on an older entry that never had one.
  time: string;
  timeTouched: boolean;
  steps: string;
  durationMin: string;
  distanceKm: string;
  intensity: Intensity;
  // A typed override; blank means "use the estimate".
  caloriesBurned: string;
  // Steps-only entries: ask for a burn estimate from the steps.
  estimateFromSteps: boolean;
  notes: string;
};

function emptyState(today: string, type: ActivityType | null): FormState {
  return {
    type,
    logDate: today,
    time: currentTimeOfDay(),
    timeTouched: false,
    steps: "",
    durationMin: "",
    distanceKm: "",
    intensity: "moderate",
    caloriesBurned: "",
    estimateFromSteps: false,
    notes: "",
  };
}

function stateFromEntry(entry: ActivityEntryRow): FormState {
  const text = (value: number | null) => (value === null ? "" : String(value));
  return {
    type: entry.type,
    logDate: entry.logDate,
    time: entry.loggedAt ? timeOfDayIn(new Date(entry.loggedAt)) : "",
    timeTouched: Boolean(entry.loggedAt),
    steps: text(entry.steps),
    durationMin: text(entry.durationMin),
    distanceKm: text(entry.distanceKm),
    intensity: entry.intensity,
    caloriesBurned: entry.caloriesBurnedManual ? text(entry.caloriesBurned) : "",
    estimateFromSteps: wasEstimatedFromSteps(entry),
    notes: entry.notes ?? "",
  };
}

// What the server receives: only the fields the type uses.
function timeToSend(state: FormState, today: string): string | undefined {
  return logTimeToSend({ time: state.time, touched: state.timeTouched }, state.logDate, today);
}

function toPayload(state: FormState, today: string, id?: string): Record<string, string> {
  const fields = state.type ? activityFields(state.type) : null;
  const payload: Record<string, string> = {
    logDate: state.logDate,
    type: state.type ?? "",
    durationMin: state.durationMin,
    intensity: state.intensity,
    caloriesBurned: state.caloriesBurned,
    estimateFromSteps: String(state.estimateFromSteps),
    notes: state.notes,
  };
  if (fields?.steps) payload.steps = state.steps;
  if (fields?.distance) payload.distanceKm = state.distanceKm;
  const time = timeToSend(state, today);
  if (time) payload.time = time;
  if (id) payload.id = id;
  return payload;
}

function wholeOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

// The estimate the server will store for these values, or null.
function previewBurn(state: FormState, weightKg: number): number | null {
  if (!state.type) return null;
  const fields = activityFields(state.type);
  const durationMin = wholeOrNull(state.durationMin);
  return autoCaloriesBurned(
    {
      type: state.type,
      intensity: state.intensity,
      steps: fields.steps ? wholeOrNull(state.steps) : null,
      durationMin: durationMin !== null && durationMin > 0 ? durationMin : null,
      estimateFromSteps: state.estimateFromSteps,
    },
    weightKg,
  );
}

const WEIGHT_SOURCE_TEXT: Record<BurnWeight["source"], string> = {
  "weigh-in": "your latest weigh-in",
  profile: "your profile weight",
  default: "a default weight. Log a weigh-in for a closer estimate",
};

// "Estimated burn": the live MET estimate, the optional manual override and
// its "Auto" reset, and for steps-only entries the opt-in estimate.
function BurnField({
  formId,
  state,
  update,
  burnWeight,
  error,
}: {
  formId: string;
  state: FormState;
  update: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  burnWeight: BurnWeight;
  error?: string;
}) {
  const estimate = previewBurn(state, burnWeight.weightKg);
  const manual = state.caloriesBurned.trim() !== "";
  const fields = state.type ? activityFields(state.type) : null;
  const stepsOnly = Boolean(fields?.steps) && state.durationMin.trim() === "";
  const id = `${formId}-calories`;
  const kg = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(burnWeight.weightKg);

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-3 rounded-xl border bg-muted/30 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`${id}-heading`} className="flex items-center gap-1.5 text-sm font-medium">
            <Flame className="size-4 text-orange-500" aria-hidden />
            Estimated burn
          </h3>
          <p className="text-xs text-muted-foreground">
            MET × {kg} kg ({WEIGHT_SOURCE_TEXT[burnWeight.source]}) × hours. An estimate, not a measurement.
          </p>
        </div>
        <p className="shrink-0 text-right text-lg font-semibold tabular-nums" aria-live="polite">
          {manual ? `${state.caloriesBurned} kcal` : estimate !== null ? `${estimate} kcal` : "—"}
          {manual ? (
            <span className="block text-[11px] font-normal text-muted-foreground">
              your value{estimate !== null ? ` · estimate ${estimate}` : ""}
            </span>
          ) : null}
        </p>
      </div>

      {stepsOnly ? (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={state.estimateFromSteps}
            onCheckedChange={(checked) => update("estimateFromSteps", checked === true)}
          />
          Estimate burn from steps
          <span className="text-xs text-muted-foreground">(about 100 steps a minute)</span>
        </label>
      ) : null}
      {estimate === null && !stepsOnly && !manual ? (
        <p className="text-xs text-muted-foreground">Add a duration to estimate the burn.</p>
      ) : null}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={id} className="text-sm font-medium">
            Your own value
            <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
          </label>
          {manual ? (
            <Button type="button" variant="ghost" size="xs" onClick={() => update("caloriesBurned", "")}>
              <RotateCcw />
              Auto
            </Button>
          ) : null}
        </div>
        <UnitInput
          id={id}
          unit="kcal"
          inputMode="numeric"
          min={0}
          placeholder={estimate !== null ? String(estimate) : undefined}
          value={state.caloriesBurned}
          onChange={(event) => update("caloriesBurned", event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-message`}
        />
        <p id={`${id}-message`} className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>
          {error ?? (manual ? "Saved exactly as typed. Auto goes back to the estimate." : "Leave blank to use the estimate.")}
        </p>
      </div>
    </section>
  );
}

function toFormData(payload: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(payload)) formData.set(key, value);
  return formData;
}

function NumberField({
  id,
  label,
  optional,
  unit,
  value,
  onChange,
  error,
  hint,
  inputMode = "numeric",
  step,
  autoFocus,
}: {
  id: string;
  label: string;
  optional?: boolean;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: React.ReactNode;
  inputMode?: "numeric" | "decimal";
  step?: number;
  autoFocus?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional ? <span className="ml-1 font-normal text-muted-foreground">(optional)</span> : null}
      </label>
      <UnitInput
        id={id}
        unit={unit}
        inputMode={inputMode}
        step={step}
        min={0}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoFocus={autoFocus}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-message` : undefined}
      />
      {error ? (
        <p id={`${id}-message`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-message`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

// The form body shared by the add and edit dialogs.
function ActivityForm({
  formId,
  today,
  burnWeight,
  state,
  setState,
  errors,
  autoFocusSteps = false,
}: {
  formId: string;
  today: string;
  burnWeight: BurnWeight;
  state: FormState;
  setState: React.Dispatch<React.SetStateAction<FormState>>;
  errors: FieldErrors;
  // "Add steps" opens with the cursor in the steps field.
  autoFocusSteps?: boolean;
}) {
  const [pendingSwitch, setPendingSwitch] = React.useState<{ type: ActivityType; clears: ActivityFieldKey[] } | null>(null);
  const fields = state.type ? activityFields(state.type) : null;
  const durationSet = state.durationMin.trim() !== "";
  const showIntensity = fields !== null && (fields.durationRequired || durationSet);

  const update = React.useCallback(
    <K extends keyof FormState>(key: K, value: FormState[K]) => setState((current) => ({ ...current, [key]: value })),
    [setState],
  );

  function switchType(next: ActivityType, clears: readonly ActivityFieldKey[]) {
    setPendingSwitch(null);
    setState((current) => {
      const out = { ...current, type: next };
      for (const field of clears) out[field] = "";
      return out;
    });
  }

  function chooseType(next: ActivityType) {
    if (next === state.type) return;
    const clears = incompatibleFields(state, next);
    if (clears.length === 0) switchType(next, clears);
    else setPendingSwitch({ type: next, clears });
  }

  const stepsValue = Number(state.steps);
  const suggestion =
    fields?.steps && fields.distance && state.distanceKm.trim() === "" && state.steps.trim() !== "" && stepsValue > 0
      ? suggestDistanceKm(stepsValue)
      : null;

  return (
    <div className="space-y-5">
      <ChoiceGroup
        name="type"
        legend="Activity"
        variant="pill"
        columns={4}
        options={ACTIVITY_TYPE_VALUES.map((value) => ({ value, label: ACTIVITY_TYPE_LABELS[value] }))}
        value={state.type ?? undefined}
        onValueChange={chooseType}
        error={errors.type}
        errorId={`${formId}-type-error`}
      />

      {pendingSwitch ? (
        <div role="alert" className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p>
            {ACTIVITY_TYPE_LABELS[pendingSwitch.type]} doesn&apos;t use {describeFields(pendingSwitch.clears)}. Switching
            clears {pendingSwitch.clears.length === 1 ? "it" : "them"}.
          </p>
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={() => switchType(pendingSwitch.type, pendingSwitch.clears)}>
              Switch and clear
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setPendingSwitch(null)}>
              Keep {state.type ? ACTIVITY_TYPE_LABELS[state.type] : "current"}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-[1fr_8rem] items-start gap-3">
        <div className="space-y-1.5">
          <label htmlFor={`${formId}-date`} className="text-sm font-medium">
            Date
          </label>
          <DatePicker
            id={`${formId}-date`}
            name="logDate"
            value={state.logDate}
            onValueChange={(value) => update("logDate", value || today)}
            max={today}
            aria-invalid={Boolean(errors.logDate)}
          />
          {errors.logDate ? <p className="text-xs text-destructive">{errors.logDate}</p> : null}
        </div>
        <LogTimeField
          id={`${formId}-time`}
          value={state.time}
          onChange={(value) => setState((current) => ({ ...current, time: value, timeTouched: true }))}
          error={errors.time}
          isToday={state.logDate === today}
        />
      </div>

      {fields ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.steps ? (
            <NumberField
              id={`${formId}-steps`}
              label="Steps"
              optional={durationSet}
              unit="steps"
              value={state.steps}
              onChange={(value) => update("steps", value)}
              error={errors.steps}
              autoFocus={autoFocusSteps}
            />
          ) : null}
          <NumberField
            id={`${formId}-duration`}
            label="Duration"
            optional={!fields.durationRequired}
            unit="min"
            value={state.durationMin}
            onChange={(value) => update("durationMin", value)}
            error={errors.durationMin}
          />
          {fields.distance ? (
            <NumberField
              id={`${formId}-distance`}
              label="Distance"
              optional
              unit="km"
              inputMode="decimal"
              step={0.1}
              value={state.distanceKm}
              onChange={(value) => update("distanceKm", value)}
              error={errors.distanceKm}
              hint={
                suggestion !== null ? (
                  <>
                    About {suggestion} km from your steps.{" "}
                    <button
                      type="button"
                      className="font-medium text-foreground underline underline-offset-2"
                      onClick={() => update("distanceKm", String(suggestion))}
                    >
                      Use it
                    </button>
                  </>
                ) : null
              }
            />
          ) : null}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
          Choose an activity to see its fields.
        </p>
      )}

      {showIntensity ? (
        <ChoiceGroup
          name="intensity"
          legend="Intensity"
          variant="pill"
          columns={3}
          options={INTENSITY_VALUES.map((value) => ({ value, label: INTENSITY_LABELS[value] }))}
          value={state.intensity}
          onValueChange={(value) => update("intensity", value)}
          error={errors.intensity}
          errorId={`${formId}-intensity-error`}
        />
      ) : null}

      {fields ? (
        <BurnField formId={formId} state={state} update={update} burnWeight={burnWeight} error={errors.caloriesBurned} />
      ) : null}

      {fields ? (
        <div className="space-y-1.5">
          <label htmlFor={`${formId}-notes`} className="text-sm font-medium">
            Notes
            <span className="ml-1 font-normal text-muted-foreground">
              {state.type === "other" ? "(say what it was)" : "(optional)"}
            </span>
          </label>
          <Textarea
            id={`${formId}-notes`}
            value={state.notes}
            maxLength={ACTIVITY.notesMaxLength}
            rows={2}
            onChange={(event) => update("notes", event.target.value)}
            aria-invalid={Boolean(errors.notes)}
          />
          <p className={cn("text-xs", errors.notes ? "text-destructive" : "text-muted-foreground")}>
            {errors.notes ?? `${state.notes.length}/${ACTIVITY.notesMaxLength}`}
          </p>
        </div>
      ) : null}
    </div>
  );
}

// State, client-side validation and submit for one dialog.
function useActivityForm({
  today,
  initial,
  entryId,
  onSaved,
}: {
  today: string;
  initial: () => FormState;
  entryId?: string;
  // `another`: the user chose "Save and add another".
  onSaved: (state: FormState, another: boolean) => void;
}) {
  const router = useRouter();
  const [state, setState] = React.useState<FormState>(initial);
  const [serverErrors, setServerErrors] = React.useState<FieldErrors>({});
  const [submitted, setSubmitted] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const payload = toPayload(state, today, entryId);
  const parsed = activityLogSchema(today).safeParse(payload);
  const clientErrors = parsed.success ? {} : toFieldErrors(parsed.error);
  // Before the first submit, only show errors for fields that hold something
  // (a bad number), not "required" messages for fields not reached yet.
  const visibleClientErrors = submitted
    ? clientErrors
    : Object.fromEntries(
        Object.entries(clientErrors).filter(([key]) => (payload[key] ?? "").toString().trim() !== ""),
      );
  const timeProblem = logTimeIssue(payload.time, state.logDate, today);
  const errors: FieldErrors = { ...visibleClientErrors, ...(timeProblem ? { time: timeProblem } : {}), ...serverErrors };
  const firstMissing = parsed.success ? null : (Object.values(clientErrors)[0] ?? null);
  // Rules that allow the save but deserve a second look, shown as you type.
  const warnings = parsed.success
    ? checkActivityConsistency({
        type: parsed.data.type,
        steps: parsed.data.steps ?? null,
        durationMin: parsed.data.durationMin ?? null,
        distanceKm: parsed.data.distanceKm ?? null,
      }).warnings
    : [];

  // A changed field drops the server's message for it.
  const setStateAndClear: React.Dispatch<React.SetStateAction<FormState>> = (next) => {
    setServerErrors({});
    setState(next);
  };

  function reset(next: FormState) {
    setState(next);
    setServerErrors({});
    setSubmitted(false);
  }

  function submit(event?: React.FormEvent, { another = false }: { another?: boolean } = {}) {
    event?.preventDefault();
    setSubmitted(true);
    if (!parsed.success || timeProblem || pending) return;
    const label = describeActivity(parsed.data);
    const resend = () => submit(undefined, { another });
    startTransition(async () => {
      try {
        const formData = toFormData(payload);
        const result = entryId ? await updateActivity(formData) : await addActivity(formData);
        if (!result.ok) {
          setServerErrors(result.fieldErrors);
          if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
          return;
        }
        const burned = result.data.caloriesBurned;
        const burnText =
          burned === null ? undefined : result.data.caloriesBurnedManual ? `${burned} kcal burned` : `About ${burned} kcal burned (estimate)`;
        const title = entryId ? HEALTH_FEEDBACK.activityUpdated : HEALTH_FEEDBACK.activityLogged;
        // Warnings never block the save (HT-ACT-05).
        if (result.data.warnings.length > 0) {
          toast.warning(title, { description: `${label}. ${result.data.warnings.join(" ")}` });
        } else {
          toast.success(title, { description: burnText ? `${label} · ${burnText}` : label });
        }
        onSaved(state, another);
        router.refresh();
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error(networkFailure("save the activity"), { action: { label: "Retry", onClick: resend } });
      }
    });
  }

  return {
    state,
    setState: setStateAndClear,
    reset,
    errors,
    warnings,
    submit,
    pending,
    canSave: parsed.success && !timeProblem && !pending,
    firstMissing,
    submitted,
  };
}

function DialogBody({
  formId,
  title,
  icon,
  description,
  today,
  burnWeight,
  form,
  submitLabel,
  onCancel,
  onBack,
  onSaveAnother,
  autoFocusSteps,
}: {
  formId: string;
  title: string;
  icon: React.ReactNode;
  description: React.ReactNode;
  today: string;
  burnWeight: BurnWeight;
  form: ReturnType<typeof useActivityForm>;
  submitLabel: string;
  onCancel: () => void;
  onBack?: () => void;
  // Shows "Save and add another" (add mode only).
  onSaveAnother?: () => void;
  autoFocusSteps?: boolean;
}) {
  return (
    <DialogContent
      className={cn(
        "flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-lg",
        // Phones: a full-height sheet.
        "max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none",
      )}
    >
      <DialogHeader className="border-b p-4">
        <DialogTitle className="flex items-center gap-2">
          {onBack ? <DialogBackButton onClick={onBack} /> : null}
          {icon}
          {title}
        </DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[calc(92dvh-9rem)] max-sm:max-h-none">
        <form id={formId} onSubmit={form.submit} noValidate className="p-4">
          <ActivityForm
            formId={formId}
            today={today}
            burnWeight={burnWeight}
            state={form.state}
            setState={form.setState}
            errors={form.errors}
            autoFocusSteps={autoFocusSteps}
          />
          {form.warnings.length > 0 ? (
            <p
              role="status"
              className="mt-4 flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              {form.warnings.join(" ")} You can still save.
            </p>
          ) : null}
        </form>
      </ScrollArea>
      <DialogFooter className="m-0 shrink-0 items-center gap-2 rounded-b-xl border-t bg-muted/40 p-4">
        {!form.canSave && !form.pending && form.firstMissing && !form.submitted ? (
          <p className="mr-auto text-xs text-muted-foreground">{form.firstMissing}</p>
        ) : null}
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        {onSaveAnother ? (
          <Button type="button" variant="secondary" disabled={!form.canSave} onClick={onSaveAnother}>
            Save and add another
          </Button>
        ) : null}
        <Button type="submit" form={formId} disabled={!form.canSave}>
          {form.pending ? "Saving..." : submitLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

// "+ Add steps" (walking, steps field first) or "+ Add workout" (no type
// chosen, so nothing is logged by accident).
export function ActivityLogDialog({
  today,
  burnWeight,
  mode,
  open: openProp,
  onOpenChange,
  onOpenChangeComplete,
  onBack,
  defaultLogDate,
  trigger,
}: {
  today: string;
  // The weight the burn preview uses (the server uses the same).
  burnWeight: BurnWeight;
  mode: ActivityDialogMode;
  // A page's preset date (applied on open); today otherwise.
  defaultLogDate?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  // Shows a back arrow that returns to the dashboard chooser.
  onBack?: () => void;
  // Replaces the default "Add steps" / "Add workout" button; null renders no
  // trigger (the dialog is opened from elsewhere).
  trigger?: React.ReactElement | null;
}) {
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = openProp ?? innerOpen;
  // Read only when the dialog opens (never during the server render).
  function presetState(): FormState {
    const logDate = defaultLogDate ?? today;
    if (mode === "steps") return emptyState(logDate, "walking");
    const last = readLastWorkout();
    if (!last) return emptyState(logDate, null);
    return { ...emptyState(logDate, last.type), durationMin: last.durationMin, intensity: last.intensity };
  }

  function setOpen(next: boolean) {
    if (openProp === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  }

  const form = useActivityForm({
    today,
    initial: () => emptyState(today, mode === "steps" ? "walking" : null),
    onSaved: (saved, another) => {
      if (mode === "workout") rememberWorkout(saved);
      // "Save and add another": a fresh form on the same date and type.
      if (another) {
        form.reset(emptyState(saved.logDate, saved.type));
      } else {
        setOpen(false);
      }
    },
  });

  // Fresh state on every open (render-time adjustment, not an effect).
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) form.reset(presetState());
  }

  const formId = `activity-add-${mode}`;
  const backfill = form.state.logDate !== today;

  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={onOpenChangeComplete}>
      {trigger === null ? null : (
        <DialogTrigger
          render={
            trigger ?? (
              <Button size="sm">
                <Plus />
                {mode === "steps" ? "Add steps" : "Add workout"}
              </Button>
            )
          }
        />
      )}
      <DialogBody
        formId={formId}
        title={mode === "steps" ? "Add steps" : "Add workout"}
        icon={
          mode === "steps" ? (
            <Footprints className="size-4 text-violet-600 dark:text-violet-400" />
          ) : (
            <Dumbbell className="size-4 text-indigo-600 dark:text-indigo-400" />
          )
        }
        description={
          backfill
            ? `Logging for ${formatIsoDate(form.state.logDate, { withYear: true })}.`
            : mode === "steps"
              ? "Enter today's steps. Add a duration or distance if you have them."
              : "Pick what you did and how long it took."
        }
        today={today}
        burnWeight={burnWeight}
        form={form}
        submitLabel="Save"
        onCancel={() => setOpen(false)}
        onBack={onBack}
        onSaveAnother={() => form.submit(undefined, { another: true })}
        autoFocusSteps={mode === "steps"}
      />
    </Dialog>
  );
}

// Edits one entry: every field, the date included.
export function ActivityEditDialog({
  entry,
  today,
  burnWeight,
  open,
  onOpenChange,
}: {
  entry: ActivityEntryRow | null;
  today: string;
  burnWeight: BurnWeight;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const form = useActivityForm({
    today,
    initial: () => (entry ? stateFromEntry(entry) : emptyState(today, null)),
    entryId: entry?.id,
    onSaved: () => onOpenChange(false),
  });

  // Fills the form from the row each time a (different) row is opened.
  const [shownId, setShownId] = React.useState<string | null>(null);
  const currentId = open ? (entry?.id ?? null) : null;
  if (currentId !== shownId) {
    setShownId(currentId);
    if (entry && currentId) form.reset(stateFromEntry(entry));
  }

  return (
    <Dialog open={open && entry !== null} onOpenChange={onOpenChange}>
      {entry ? (
        <DialogBody
          formId={`activity-edit-${entry.id}`}
          title="Edit activity"
          icon={<Dumbbell className="size-4 text-muted-foreground" />}
          description={`Logged ${formatIsoDate(entry.logDate, { withYear: true })}.`}
          today={today}
          burnWeight={burnWeight}
          form={form}
          submitLabel="Save changes"
          onCancel={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}
