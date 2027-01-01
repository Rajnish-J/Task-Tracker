"use client";

import * as React from "react";
import { Zap } from "lucide-react";

import { ChoiceGroup } from "@/components/health/choice-group";
import { HealthField, HealthForm, HealthSubmitButton } from "@/components/health/health-form";
import { UnitInput } from "@/components/health/unit-input";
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
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { HEALTH_LIMITS, type FoodBaseUnit } from "@/lib/health/constants";
import { NUTRIENTS } from "@/lib/health/nutrients";
import { buildQuickFood, QUICK_NUTRIENTS, type QuickBasis } from "@/lib/health/quick-food";
import type { FoodItemValues } from "@/lib/health/validation";

// Add a food that isn't in the catalog to the meal being composed, from the
// numbers on its pack or a web search. Nothing is saved here: the composer
// logs it, then asks whether to keep it (save-quick-foods-dialog.tsx).
export function QuickFoodDialog({
  open,
  onOpenChange,
  initialName,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName: string;
  onAdd: (food: FoodItemValues) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="size-4 text-muted-foreground" />
            Quick add food
          </DialogTitle>
          <DialogDescription>Copy the numbers from the pack or a web search. Only calories are required.</DialogDescription>
        </DialogHeader>
        <QuickFoodForm
          initialName={initialName}
          onAdd={(food) => {
            onAdd(food);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// Mounted with the dialog's content, so every open starts fresh.
function QuickFoodForm({ initialName, onAdd }: { initialName: string; onAdd: (food: FoodItemValues) => void }) {
  const [basis, setBasis] = React.useState<QuickBasis>("per100");
  const [baseUnit, setBaseUnit] = React.useState<FoodBaseUnit>("g");

  return (
    <HealthForm<FoodItemValues>
      idPrefix="quick-food"
      action={async (formData) => {
        const text = (name: string) => String(formData.get(name) ?? "");
        const result = buildQuickFood({
          name: text("name"),
          basis,
          baseUnit,
          servingSize: text("servingSize"),
          ...Object.fromEntries(QUICK_NUTRIENTS.map((key) => [key, text(key)])),
        });
        return result.ok
          ? { ok: true, data: result.food }
          : { ok: false, code: "invalid", fieldErrors: result.fieldErrors, message: "Check the highlighted fields." };
      }}
      onSuccess={onAdd}
      className="space-y-4"
    >
      <ScrollArea viewportClassName="max-h-[60dvh]">
        <div className="space-y-4 p-1 pr-3">
          <HealthField name="name" label="Name">
            {(props) => (
              <Input
                {...props}
                required
                autoFocus
                autoComplete="off"
                maxLength={HEALTH_LIMITS.food.nameMaxLength}
                defaultValue={initialName}
                placeholder="Masala peanuts"
              />
            )}
          </HealthField>
          <ChoiceGroup<QuickBasis>
            name="basis"
            legend="The numbers are for"
            variant="pill"
            columns={2}
            value={basis}
            onValueChange={setBasis}
            options={[
              { value: "per100", label: `100 ${baseUnit}` },
              { value: "serving", label: "1 serving" },
            ]}
          />
          <ChoiceGroup<FoodBaseUnit>
            name="baseUnit"
            legend="Measured in"
            variant="pill"
            columns={2}
            value={baseUnit}
            onValueChange={setBaseUnit}
            options={[
              { value: "g", label: "Grams" },
              { value: "ml", label: "Millilitres" },
            ]}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {QUICK_NUTRIENTS.map((key) => (
              <HealthField key={key} name={key} label={NUTRIENTS[key].label}>
                {(props) => (
                  <UnitInput
                    {...props}
                    unit={NUTRIENTS[key].unit}
                    step="any"
                    min={0}
                    required={key === "calories"}
                    placeholder={key === "calories" ? "" : "—"}
                  />
                )}
              </HealthField>
            ))}
          </div>
          <HealthField
            name="servingSize"
            label={
              <>
                Weight of one serving <span className="font-normal text-muted-foreground">(optional)</span>
              </>
            }
            hint={
              basis === "serving"
                ? `If you leave it blank, a serving is assumed to be about 100 ${baseUnit}. The calories stay as you typed them.`
                : "Fill it in to log this food by the serving."
            }
          >
            {(props) => <UnitInput {...props} unit={baseUnit} step="any" min={0} placeholder="—" />}
          </HealthField>
        </div>
      </ScrollArea>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <HealthSubmitButton pendingLabel="Adding...">Add to meal</HealthSubmitButton>
      </DialogFooter>
    </HealthForm>
  );
}
