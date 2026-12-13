"use client";

import * as React from "react";
import { Plus, Scale } from "lucide-react";

import { saveBodyMetric, type SaveBodyMetricData } from "@/app/health-actions";
import { HealthField, HealthForm, HealthSubmitButton, useHealthField, FieldMessage } from "@/components/health/health-form";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { formatSignedKg } from "@/lib/health/progress";

export type BodyMetricPrefill = {
  logDate: string;
  weightKg: number;
  bodyFatPct: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  notes: string | null;
};

function toastFor(data: SaveBodyMetricData): string {
  if (data.deltaKg === null) return `Weigh-in saved: ${data.weightKg.toFixed(1)} kg`;
  return `${formatSignedKg(data.deltaKg)} since last entry`;
}

const numberValue = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

// Add (or update) a weigh-in. Saving a date that already has one updates it.
// Prefills from the latest weigh-in so a daily entry is one number to change.
export function BodyMetricDialog({
  today,
  latest,
  trigger,
}: {
  today: string;
  // The most recent weigh-in, used to prefill the fields.
  latest?: BodyMetricPrefill | null;
  trigger?: React.ReactElement;
}) {
  const [open, setOpen] = React.useState(false);
  // Remount the form on every open so it starts from fresh defaults.
  const [formKey, setFormKey] = React.useState(0);
  const sameDay = latest?.logDate === today;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFormKey((key) => key + 1);
      }}
    >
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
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
          successMessage={toastFor}
          onSuccess={() => setOpen(false)}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField today={today} />
            <HealthField
              name="weightKg"
              label="Weight (kg)"
              hint={`${HEALTH_LIMITS.weightKg.min}–${HEALTH_LIMITS.weightKg.max} kg`}
            >
              {(props) => (
                <Input
                  {...props}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={HEALTH_LIMITS.weightKg.min}
                  max={HEALTH_LIMITS.weightKg.max}
                  required
                  autoFocus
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
              <OptionalMeasure name="bodyFatPct" label="Body fat (%)" range={HEALTH_LIMITS.bodyFatPct} value={latest?.bodyFatPct} />
              <OptionalMeasure name="waistCm" label="Waist (cm)" range={HEALTH_LIMITS.circumferenceCm} value={latest?.waistCm} />
              <OptionalMeasure name="chestCm" label="Chest (cm)" range={HEALTH_LIMITS.circumferenceCm} value={latest?.chestCm} />
              <OptionalMeasure name="hipCm" label="Hip (cm)" range={HEALTH_LIMITS.circumferenceCm} value={latest?.hipCm} />
            </div>
          </fieldset>

          <HealthField name="notes" label="Notes">
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                maxLength={HEALTH_LIMITS.notesMaxLength}
                placeholder="After breakfast, new scale…"
                defaultValue={sameDay ? (latest?.notes ?? "") : ""}
              />
            )}
          </HealthField>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <HealthSubmitButton pendingLabel="Saving...">Save weigh-in</HealthSubmitButton>
          </DialogFooter>
        </HealthForm>
      </DialogContent>
    </Dialog>
  );
}

function DateField({ today }: { today: string }) {
  const field = useHealthField("logDate");
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" htmlFor={field.id}>
        Date
      </label>
      <DatePicker
        id={field.id}
        name="logDate"
        defaultValue={today}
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
  range,
  value,
}: {
  name: string;
  label: string;
  range: { min: number; max: number };
  value: number | null | undefined;
}) {
  return (
    <HealthField name={name} label={<span className="text-xs font-medium text-muted-foreground">{label}</span>}>
      {(props) => (
        <Input
          {...props}
          type="number"
          inputMode="decimal"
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
