"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { scaleNutrients, type ScaledNutrients } from "@/lib/health/calculations";
import { HEALTH_LIMITS, type FoodEntryUnit } from "@/lib/health/constants";
import { formatNutrientValue } from "@/lib/health/food-format";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import type { NutrientKey } from "@/lib/health/nutrients";
import { cn } from "@/lib/utils";

// Quantity + unit for one selected food, with a live nutrient preview
// (spec 4 HT-FOOD-06). Pieces convert through the food's serving size; g/ml
// must match its base unit, and a mismatch is explained instead of guessed.
// The parent receives every change; `scaled.ok` false means "don't submit".

export type FoodQuantityValue = {
  food: FoodSearchResult;
  quantity: number;
  unit: FoodEntryUnit;
  scaled: ScaledNutrients;
};

const PREVIEW: { key: NutrientKey; label: string; unit: string }[] = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "proteinG", label: "Protein", unit: "g" },
  { key: "carbsG", label: "Carbs", unit: "g" },
  { key: "fatG", label: "Fat", unit: "g" },
  { key: "sugarG", label: "Sugar", unit: "g" },
  { key: "fiberG", label: "Fiber", unit: "g" },
];

function defaultsFor(
  food: FoodSearchResult,
  initial?: { quantity: number; unit: FoodEntryUnit },
): { quantity: string; unit: FoodEntryUnit } {
  if (initial) return { quantity: String(initial.quantity), unit: initial.unit };
  return food.servingSizeG ? { quantity: "1", unit: "piece" } : { quantity: "100", unit: food.baseUnit };
}

type Chip = { label: string; quantity: string; unit: FoodEntryUnit };

const COMPACT_SERVING_CHIPS = 4;

// One quick pick per named serving. A serving that is a whole number of the
// food's pieces is logged in pieces ("2 idlis" → 2 piece), others by weight.
function servingChipsFor(food: FoodSearchResult): Chip[] {
  return (food.servings ?? []).map((serving) => {
    const pieces = food.servingSizeG ? serving.amountG / food.servingSizeG : Number.NaN;
    const whole = Math.round(pieces);
    return Number.isFinite(pieces) && whole >= 1 && Math.abs(pieces - whole) < 1e-6
      ? { label: serving.label, quantity: String(whole), unit: "piece" as const }
      : { label: serving.label, quantity: String(serving.amountG), unit: food.baseUnit };
  });
}

function parseQuantity(text: string): number {
  return text.trim() === "" ? Number.NaN : Number(text);
}

export function FoodQuantityInput({
  food,
  onChange,
  initial,
  units,
  compact = false,
  idPrefix = "food-quantity",
  className,
}: {
  food: FoodSearchResult;
  onChange?: (value: FoodQuantityValue) => void;
  // Starting amount (edit mode); otherwise 1 piece or 100 g/ml. Used for the
  // first food only: picking another food resets to its defaults.
  initial?: { quantity: number; unit: FoodEntryUnit };
  // Restrict the unit choice (e.g. an entry whose food left the catalog).
  units?: readonly FoodEntryUnit[];
  // Only the food's own servings as quick chips, and a smaller preview
  // (meal composer rows).
  compact?: boolean;
  idPrefix?: string;
  className?: string;
}) {
  const [state, setState] = React.useState(() => ({ foodId: food.id, ...defaultsFor(food, initial) }));
  // A different food resets to its defaults (render-time state adjustment).
  if (state.foodId !== food.id) setState({ foodId: food.id, ...defaultsFor(food) });

  const quantity = parseQuantity(state.quantity);
  const scaled = React.useMemo(() => scaleNutrients(food, quantity, state.unit), [food, quantity, state.unit]);

  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  });
  React.useEffect(() => {
    onChangeRef.current?.({ food, quantity, unit: state.unit, scaled });
  }, [food, quantity, state.unit, scaled]);

  const unitItems = [
    { value: "g", label: "g" },
    { value: "ml", label: "ml" },
    ...(food.servingSizeG
      ? [{ value: "piece", label: `${food.servingLabel?.replace(/^1\s+/, "") || "piece"} (${food.servingSizeG} ${food.baseUnit})` }]
      : []),
  ].filter((item) => !units || units.includes(item.value as FoodEntryUnit));

  // A food's named servings ("1 idli (40 g)", "1 bowl (150 g)") come first;
  // compact rows show only those.
  const servingChips = servingChipsFor(food).slice(0, compact ? COMPACT_SERVING_CHIPS : undefined);
  const chips: Chip[] = (
    servingChips.length > 0
      ? compact
        ? servingChips
        : [...servingChips, { label: `100 ${food.baseUnit}`, quantity: "100", unit: food.baseUnit }]
      : compact
        ? []
        : [
            { label: `50 ${food.baseUnit}`, quantity: "50", unit: food.baseUnit },
            { label: `100 ${food.baseUnit}`, quantity: "100", unit: food.baseUnit },
            ...(food.servingSizeG ? [{ label: food.servingLabel || "1 piece", quantity: "1", unit: "piece" as const }] : []),
            ...(food.servingSizeG ? [{ label: "2 pieces", quantity: "2", unit: "piece" as const }] : []),
          ]
  ).filter((chip) => !units || units.includes(chip.unit));

  const set = (patch: Partial<{ quantity: string; unit: FoodEntryUnit }>) => setState((prev) => ({ ...prev, ...patch }));
  const quantityId = `${idPrefix}-quantity`;
  const messageId = `${idPrefix}-message`;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <label htmlFor={quantityId} className="text-sm font-medium">
            Quantity
          </label>
          <Input
            id={quantityId}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            max={HEALTH_LIMITS.food.quantity.max}
            value={state.quantity}
            aria-invalid={!scaled.ok || undefined}
            aria-describedby={!scaled.ok ? messageId : undefined}
            onChange={(event) => set({ quantity: event.target.value })}
            className="h-9 w-28 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
        </div>
        <div className="space-y-1.5">
          <span className="sr-only" id={`${idPrefix}-unit-label`}>
            Unit
          </span>
          <Select items={unitItems} value={state.unit} onValueChange={(next) => next && set({ unit: next as FoodEntryUnit })}>
            <SelectTrigger aria-labelledby={`${idPrefix}-unit-label`} className="h-9 min-w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {unitItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-1.5 pb-0.5">
          {chips.map((chip, index) => {
            const active = chip.quantity === state.quantity && chip.unit === state.unit;
            return (
              <button
                key={`${index}-${chip.label}`}
                type="button"
                aria-pressed={active}
                onClick={() => set({ quantity: chip.quantity, unit: chip.unit })}
                className={cn(
                  "h-7 rounded-full border px-2.5 text-xs font-medium transition-colors hover:bg-muted",
                  active && "border-primary bg-primary/10 text-primary hover:bg-primary/15",
                )}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {scaled.ok && compact ? (
        <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {formatNutrientValue("proteinG", scaled.quantityInBase)} {food.baseUnit} ·{" "}
          <span className="font-medium text-foreground">{formatNutrientValue("calories", scaled.calories ?? 0)} kcal</span> · P{" "}
          {formatNutrientValue("proteinG", scaled.proteinG ?? 0)} · C {formatNutrientValue("carbsG", scaled.carbsG ?? 0)} · F{" "}
          {formatNutrientValue("fatG", scaled.fatG ?? 0)} g
        </p>
      ) : scaled.ok ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {formatNutrientValue("proteinG", scaled.quantityInBase)} {food.baseUnit}
            {state.unit === "piece" ? ` (${state.quantity} × ${food.servingSizeG} ${food.baseUnit})` : ""}
          </p>
          <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-live="polite">
            {PREVIEW.map(({ key, label, unit }) => (
              <div key={key} className="rounded-lg border bg-muted/30 px-2.5 py-2">
                <dt className="text-[11px] text-muted-foreground">{label}</dt>
                <dd className="text-sm font-semibold tabular-nums">
                  {formatNutrientValue(key, scaled[key] ?? 0)}
                  <span className="ml-0.5 text-xs font-normal text-muted-foreground">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p id={messageId} role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          {scaled.message}
        </p>
      )}
    </div>
  );
}
