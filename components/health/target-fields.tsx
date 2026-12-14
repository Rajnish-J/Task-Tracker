"use client";

import { FieldMessage } from "@/components/health/health-form";
import { UnitInput } from "@/components/health/unit-input";
import { HEALTH_TARGET_KEYS, type HealthTargetKey } from "@/lib/health/calculations";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import type { FieldErrors } from "@/lib/health/validation";
import { cn } from "@/lib/utils";

export const TARGET_FIELD_META: Record<HealthTargetKey, { label: string; unit: string; step: number }> = {
  calorieTarget: { label: "Calories", unit: "kcal", step: 10 },
  proteinTargetG: { label: "Protein", unit: "g", step: 1 },
  carbTargetG: { label: "Carbs", unit: "g", step: 1 },
  fatTargetG: { label: "Fat", unit: "g", step: 1 },
  fiberTargetG: { label: "Fiber", unit: "g", step: 1 },
  sugarLimitG: { label: "Sugar limit", unit: "g", step: 1 },
  waterTargetMl: { label: "Water", unit: "ml", step: 50 },
  stepTarget: { label: "Steps", unit: "steps", step: 500 },
};

// The eight daily target inputs. Controlled when `values` + `onChange` are
// given (onboarding), otherwise uncontrolled with `defaultValues` (settings).
export function TargetFields({
  idPrefix,
  values,
  defaultValues,
  onChange,
  errors,
  calculated,
}: {
  idPrefix: string;
  values?: Record<HealthTargetKey, string>;
  defaultValues?: Partial<Record<HealthTargetKey, number | null>>;
  onChange?: (key: HealthTargetKey, value: string) => void;
  errors: FieldErrors;
  // Calculated values, shown as a hint when a field differs from them.
  calculated?: Partial<Record<HealthTargetKey, number>> | null;
}) {
  return (
    // Sized by its container, not the viewport: 2, 4 or all 8 per row.
    <div className="@container">
      <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4 @5xl:grid-cols-8">
      {HEALTH_TARGET_KEYS.map((key) => {
        const meta = TARGET_FIELD_META[key];
        const id = `${idPrefix}-${key}`;
        const error = errors[key];
        const current = values ? values[key] : defaultValues?.[key];
        const suggestion = calculated?.[key];
        const differs = suggestion !== undefined && current !== undefined && current !== null && String(current) !== String(suggestion);
        return (
          <div key={key} className="space-y-1.5">
            <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
              {meta.label}
            </label>
            <UnitInput
              id={id}
              name={key}
              unit={meta.unit}
              inputMode="numeric"
              min={HEALTH_LIMITS.minTargets[key] ?? 1}
              max={HEALTH_LIMITS.maxTargets[key]}
              step={meta.step}
              required
              className={cn(differs && "border-amber-500/60")}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : differs ? `${id}-hint` : undefined}
              {...(values
                ? { value: values[key], onChange: (event) => onChange?.(key, event.target.value) }
                : { defaultValue: defaultValues?.[key] ?? "" })}
            />
            <FieldMessage
              id={id}
              error={error}
              hint={differs ? `Calculated: ${suggestion!.toLocaleString("en-US")}` : undefined}
            />
          </div>
        );
      })}
      </div>
    </div>
  );
}
