"use client";

import * as React from "react";
import { Plus, Scale } from "lucide-react";

import { saveBodyMetric, type SaveBodyMetricData } from "@/app/health-actions";
import {
  FieldMessage,
  HealthField,
  HealthForm,
  HealthSubmitButton,
  useHealthField,
  type HealthSuccessMessage,
} from "@/components/health/health-form";
import { DialogBackButton } from "@/components/health/dialog-back-button";
import { UnitInput } from "@/components/health/unit-input";
import { currentTimeOfDay, LogTimeField, logTimeIssue } from "@/components/health/log-time-field";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { timeOfDayIn } from "@/lib/health/dates";
import { HEALTH_FEEDBACK } from "@/lib/health/feedback";
import { formatSignedKg } from "@/lib/health/progress";
import { bodyMetricSchema, formDataToObject, toFieldErrors, type FieldErrors } from "@/lib/health/validation";

export type BodyMetricPrefill = {
  logDate: string;
  weightKg: number;
  bodyFatPct: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  notes: string | null;
  // ISO instant the weigh-in was taken, if recorded.
  loggedAt?: string | null;
};

export function weighInToast(data: SaveBodyMetricData): HealthSuccessMessage {
  const weight = `${data.weightKg.toFixed(1)} kg`;
  return {
    title: HEALTH_FEEDBACK.weighInSaved,
    description: data.deltaKg === null ? weight : `${weight} · ${formatSignedKg(data.deltaKg)} since last entry`,
  };
}

// The shared schema, run in the browser before saving (HT-ADD-05).
export function validateWeighIn(today: string) {
  return (formData: FormData): FieldErrors | null => {
    const parsed = bodyMetricSchema(today).safeParse(formDataToObject(formData));
    return parsed.success ? null : toFieldErrors(parsed.error);
  };
}

const numberValue = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

// Add (or update) a weigh-in. Saving a date that already has one updates it.
// Prefills from the latest weigh-in so a daily entry is one number to change.
export function BodyMetricDialog({
  today,
  latest,
  open: openProp,
  onOpenChange,
  onOpenChangeComplete,
  onBack,
  defaultLogDate,
  trigger,
}: {
  today: string;
  // A page's preset date (applied on open); today otherwise.
  defaultLogDate?: string;
  // The most recent weigh-in, used to prefill the fields.
  latest?: BodyMetricPrefill | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  // Shows a back arrow that returns to the dashboard chooser.
  onBack?: () => void;
  // Replaces the default "Add weigh-in" button; null renders no trigger (the
  // dialog is opened from elsewhere).
  trigger?: React.ReactElement | null;
}) {
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = openProp ?? innerOpen;
  // Remount the form on every open so it starts from fresh defaults
  // (render-time adjustment, not an effect).
  const [formKey, setFormKey] = React.useState(0);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFormKey((key) => key + 1);
  }
  const sameDay = latest?.logDate === today;

  function setOpen(next: boolean) {
    if (openProp === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={onOpenChangeComplete}>
      {trigger === null ? null : (
        <DialogTrigger
          render={
            trigger ?? (
              <Button size="sm">
                <Plus />
                Add weigh-in
              </Button>
            )
          }
        />
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {onBack ? <DialogBackButton onClick={onBack} /> : null}
            <Scale className="size-4 text-muted-foreground" />
            {sameDay ? "Update today's weigh-in" : "Add weigh-in"}
          </DialogTitle>
          <DialogDescription>
            One entry per day. Saving a date that already has a weigh-in updates it.
          </DialogDescription>
        </DialogHeader>
        <HealthForm
          key={formKey}
          action={saveBodyMetric}
          idPrefix="body-metric"
          successMessage={weighInToast}
          validate={validateWeighIn(today)}
          actionLabel="save the weigh-in"
          onSuccess={() => setOpen(false)}
          className="space-y-4"
        >
          <WeighInFields today={today} latest={latest} logDate={defaultLogDate ?? today} autoFocus />

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <HealthSubmitButton pendingLabel="Saving...">Save weigh-in</HealthSubmitButton>
          </DialogFooter>
        </HealthForm>
      </DialogContent>
    </Dialog>
  );
}

// The weigh-in fields: date, time, weight, optional measurements and notes. Shared
// by this dialog and the Body tab of Health settings, so both save the same
// way (one entry per day; saving a date that has one updates it). Prefilled
// from the latest weigh-in.
export function WeighInFields({
  today,
  latest,
  logDate,
  autoFocus = false,
}: {
  today: string;
  latest?: BodyMetricPrefill | null;
  logDate: string;
  autoFocus?: boolean;
}) {
  const [date, setDate] = React.useState(logDate);
  return (
    <>
      <div className="grid grid-cols-[1fr_8rem] items-start gap-3">
        <DateField today={today} defaultValue={logDate} onValueChange={(value) => setDate(value || today)} />
        <TimeField
          today={today}
          logDate={date}
          savedAt={latest?.logDate === date ? (latest.loggedAt ?? null) : null}
        />
      </div>

      <div>
        <HealthField
          name="weightKg"
          label="Weight"
          hint={`${HEALTH_LIMITS.weightKg.min}–${HEALTH_LIMITS.weightKg.max} kg`}
        >
          {(props) => (
            <UnitInput
              {...props}
              unit="kg"
              step="0.1"
              min={HEALTH_LIMITS.weightKg.min}
              max={HEALTH_LIMITS.weightKg.max}
              required
              autoFocus={autoFocus}
              defaultValue={numberValue(latest?.weightKg)}
            />
          )}
        </HealthField>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">
          Measurements <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <OptionalMeasure name="bodyFatPct" label="Body fat" unit="%" range={HEALTH_LIMITS.bodyFatPct} value={latest?.bodyFatPct} />
          <OptionalMeasure name="waistCm" label="Waist" unit="cm" range={HEALTH_LIMITS.circumferenceCm} value={latest?.waistCm} />
          <OptionalMeasure name="chestCm" label="Chest" unit="cm" range={HEALTH_LIMITS.circumferenceCm} value={latest?.chestCm} />
          <OptionalMeasure name="hipCm" label="Hip" unit="cm" range={HEALTH_LIMITS.circumferenceCm} value={latest?.hipCm} />
        </div>
      </fieldset>

      <HealthField name="notes" label="Notes">
        {(props) => (
          <Textarea
            {...props}
            rows={2}
            maxLength={HEALTH_LIMITS.notesMaxLength}
            placeholder="After breakfast, new scale…"
            defaultValue={latest?.logDate === logDate ? (latest?.notes ?? "") : ""}
          />
        )}
      </HealthField>
    </>
  );
}

// Shows the saved time, else now on today. Only a picked time is posted, so
// re-saving a day keeps the time it has.
function TimeField({ today, logDate, savedAt }: { today: string; logDate: string; savedAt: string | null }) {
  const field = useHealthField("time");
  const [picked, setPicked] = React.useState("");
  const shown = picked || (savedAt ? timeOfDayIn(new Date(savedAt)) : logDate === today ? currentTimeOfDay() : "");
  return (
    <>
      {picked ? <input type="hidden" name={field.name} value={picked} /> : null}
      <LogTimeField
        id={field.id}
        value={shown}
        onChange={setPicked}
        error={field.error ?? logTimeIssue(picked || undefined, logDate, today)}
        isToday={logDate === today}
      />
    </>
  );
}

function DateField({
  today,
  defaultValue,
  onValueChange,
}: {
  today: string;
  defaultValue: string;
  onValueChange: (value: string) => void;
}) {
  const field = useHealthField("logDate");
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={field.id}>
        Date
      </label>
      <DatePicker
        id={field.id}
        name="logDate"
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        max={today}
        aria-invalid={Boolean(field.error)}
        aria-describedby={field.error ? `${field.id}-error` : undefined}
      />
      <FieldMessage id={field.id} error={field.error} />
    </div>
  );
}

function OptionalMeasure({
  name,
  label,
  unit,
  range,
  value,
}: {
  name: string;
  label: string;
  unit: string;
  range: { min: number; max: number };
  value: number | null | undefined;
}) {
  return (
    <HealthField name={name} label={<span className="text-xs font-medium text-muted-foreground">{label}</span>}>
      {(props) => (
        <UnitInput
          {...props}
          unit={unit}
          step="0.1"
          min={range.min}
          max={range.max}
          placeholder="—"
          defaultValue={numberValue(value)}
        />
      )}
    </HealthField>
  );
}
