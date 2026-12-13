"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

import { updateFoodEntry } from "@/app/health-actions";
import { ChoiceGroup } from "@/components/health/choice-group";
import { FoodQuantityInput, type FoodQuantityValue } from "@/components/health/food-quantity-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MEAL_TYPE_LABELS, MEAL_TYPE_VALUES, type MealType } from "@/lib/health/constants";
import { formatIsoDate } from "@/lib/health/dates";
import type { EntryFood } from "@/lib/health/data";
import { snapshotFood, type NutritionEntryRow } from "@/lib/health/nutrition";
import { pickNutrients } from "@/lib/health/nutrients";
import { isRedirectError } from "@/lib/toast-action";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";

export type EditableEntry = NutritionEntryRow & { food: EntryFood };

// Compact editor for one logged food: quantity, unit and meal (spec 5
// HT-NUTRI-06). Saving recomputes the snapshot on the server; changing the
// meal moves the entry to that day's meal of that type.
export function FoodEntryEditDialog({
  entry,
  open,
  onOpenChange,
}: {
  entry: EditableEntry | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [value, setValue] = React.useState<FoodQuantityValue | null>(null);
  const [mealType, setMealType] = React.useState<MealType>(entry?.mealType ?? "breakfast");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const [shownId, setShownId] = React.useState<string | null>(null);
  if (open && entry && entry.id !== shownId) {
    setShownId(entry.id);
    setMealType(entry.mealType);
    setValue(null);
    setError(null);
  }

  const stand = React.useMemo(() => {
    if (!entry || entry.food) return null;
    return snapshotFood({
      id: entry.id,
      foodName: entry.foodName,
      brand: entry.brand,
      quantity: entry.quantity,
      unit: entry.unit,
      snapshot: { ...pickNutrients(entry), quantityInBase: entry.quantityInBase },
    });
  }, [entry]);
  const food = entry?.food ?? stand?.food ?? null;

  const unchanged =
    entry !== null &&
    value !== null &&
    value.quantity === entry.quantity &&
    value.unit === entry.unit &&
    mealType === entry.mealType;
  const canSave = Boolean(entry && value?.scaled.ok && !unchanged && !pending);

  function save() {
    if (!entry || !value || !canSave) return;
    const formData = new FormData();
    formData.set("entryId", entry.id);
    formData.set("quantity", String(value.quantity));
    formData.set("unit", value.unit);
    formData.set("mealType", mealType);
    startTransition(async () => {
      try {
        const result = await updateFoodEntry(formData);
        if (!result.ok) {
          const message = Object.values(result.fieldErrors)[0] ?? result.message;
          setError(message);
          toast.error(result.message);
          return;
        }
        toast.success(HEALTH_FEEDBACK.entryUpdated, { description: entry.foodName });
        onOpenChange(false);
        router.refresh();
      } catch (caught) {
        if (isRedirectError(caught)) throw caught;
        toast.error(networkFailure("update the entry"));
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-4 text-muted-foreground" />
            Edit {entry?.foodName ?? "entry"}
          </DialogTitle>
          <DialogDescription>
            {entry ? `${MEAL_TYPE_LABELS[entry.mealType]} · ${formatIsoDate(entry.logDate, { withYear: true })}` : null}
            {stand ? " · removed from the catalog, so only the amount can change." : null}
          </DialogDescription>
        </DialogHeader>

        {entry && food ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <FoodQuantityInput
              key={entry.id}
              food={food}
              initial={{ quantity: entry.quantity, unit: entry.unit }}
              units={stand?.units}
              idPrefix={`entry-edit-${entry.id}`}
              onChange={setValue}
            />
            <ChoiceGroup
              name="mealType"
              legend="Meal"
              variant="pill"
              columns={4}
              value={mealType}
              onValueChange={setMealType}
              options={MEAL_TYPE_VALUES.map((type) => ({ value: type, label: MEAL_TYPE_LABELS[type] }))}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={!canSave}>
                {pending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
