"use client";

import * as React from "react";
import { ChevronDown, Utensils } from "lucide-react";

import { createCustomFood } from "@/app/health-actions";
import { ChoiceGroup } from "@/components/health/choice-group";
import { HealthField, HealthForm, HealthSubmitButton, useHealthField, FieldMessage } from "@/components/health/health-form";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  FOOD_BASE_UNIT_VALUES,
  FOOD_CATEGORY_LABELS,
  FOOD_CATEGORY_VALUES,
  HEALTH_LIMITS,
  type FoodBaseUnit,
} from "@/lib/health/constants";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { NUTRIENTS, type NutrientKey } from "@/lib/health/nutrients";

// Create one of your own foods for a dish missing from the catalog
// (spec 4 HT-FOOD-05/06). Only you see it. Nutrition is entered per 100 g
// (or 100 ml), like every catalog row; on success the parent gets the new
// food so it can be selected straight away.

const MAIN_NUTRIENTS: NutrientKey[] = ["calories", "proteinG", "carbsG", "sugarG", "fatG", "fiberG"];
const EXTRA_NUTRIENTS: NutrientKey[] = ["saturatedFatG", "sodiumMg"];

const CATEGORY_ITEMS = FOOD_CATEGORY_VALUES.map((value) => ({ value, label: FOOD_CATEGORY_LABELS[value] }));

export function CustomFoodDialog({
  open,
  onOpenChange,
  initialName = "",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName?: string;
  onCreated: (food: FoodSearchResult) => void;
}) {
  // Remount the form on every open so it starts from fresh defaults.
  const [formKey, setFormKey] = React.useState(0);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFormKey((key) => key + 1);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Utensils className="size-4 text-muted-foreground" />
            Create a custom food
          </DialogTitle>
          <DialogDescription>Only you will see it. Enter nutrition per 100 g, or per 100 ml for liquids.</DialogDescription>
        </DialogHeader>
        <HealthForm
          key={formKey}
          action={createCustomFood}
          idPrefix="custom-food"
          successMessage={(food) => `${food.name} added to your foods`}
          onSuccess={(food) => {
            onOpenChange(false);
            onCreated(food);
          }}
          className="space-y-4"
        >
          <CustomFoodFields initialName={initialName} />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <HealthSubmitButton pendingLabel="Creating...">Create food</HealthSubmitButton>
          </DialogFooter>
        </HealthForm>
      </DialogContent>
    </Dialog>
  );
}

function CustomFoodFields({ initialName }: { initialName: string }) {
  const [baseUnit, setBaseUnit] = React.useState<FoodBaseUnit>("g");
  const [showMore, setShowMore] = React.useState(false);
  const limits = HEALTH_LIMITS.food;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <HealthField name="name" label="Name" className="sm:col-span-2">
          {(props) => (
            <Input {...props} required autoFocus maxLength={limits.nameMaxLength} defaultValue={initialName} placeholder="Mom's rajma" />
          )}
        </HealthField>
        <HealthField name="brand" label={<Optional>Brand</Optional>}>
          {(props) => <Input {...props} maxLength={limits.brandMaxLength} placeholder="Homemade" />}
        </HealthField>
        <CategoryField />
      </div>

      <BaseUnitField value={baseUnit} onChange={setBaseUnit} />

      <div className="grid gap-4 sm:grid-cols-2">
        <HealthField name="servingLabel" label={<Optional>Serving label</Optional>} hint="Lets you log it in pieces.">
          {(props) => <Input {...props} maxLength={limits.servingLabelMaxLength} placeholder="1 katori" />}
        </HealthField>
        <HealthField name="servingSizeG" label={<Optional>Serving size</Optional>}>
          {(props) => <UnitInput {...props} unit={baseUnit} step="any" min={limits.servingSize.min} placeholder="150" />}
        </HealthField>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Nutrition per 100 {baseUnit}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {MAIN_NUTRIENTS.map((key) => (
            <NutrientField key={key} nutrient={key} required={key === "calories"} />
          ))}
        </div>
        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => setShowMore((value) => !value)}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={showMore ? "size-3.5 rotate-180 transition-transform" : "size-3.5 transition-transform"} />
          More nutrients
        </button>
        {/* Hidden rather than unmounted so typed values still post. */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" hidden={!showMore}>
          {EXTRA_NUTRIENTS.map((key) => (
            <NutrientField key={key} nutrient={key} />
          ))}
        </div>
      </fieldset>

      <HealthField name="aliases" label={<Optional>Also known as</Optional>} hint="Separate names with commas. They help search find it.">
        {(props) => <Input {...props} placeholder="rajma chawal, kidney beans" />}
      </HealthField>
    </>
  );
}

function Optional({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children} <span className="font-normal text-muted-foreground">(optional)</span>
    </>
  );
}

function NutrientField({ nutrient, required }: { nutrient: NutrientKey; required?: boolean }) {
  const info = NUTRIENTS[nutrient];
  return (
    <HealthField name={nutrient} label={<span className="text-xs font-medium text-muted-foreground">{info.label}</span>}>
      {(props) => (
        <UnitInput {...props} unit={info.unit} step="any" min={0} max={info.max} required={required} placeholder={required ? "" : "0"} />
      )}
    </HealthField>
  );
}

function CategoryField() {
  const field = useHealthField("category");
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" id={`${field.id}-label`}>
        Category
      </label>
      <Select name="category" items={CATEGORY_ITEMS} defaultValue="other">
        <SelectTrigger
          id={field.id}
          aria-labelledby={`${field.id}-label`}
          aria-invalid={field.error ? true : undefined}
          className="h-9 w-full"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CATEGORY_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldMessage id={field.id} error={field.error} />
    </div>
  );
}

function BaseUnitField({ value, onChange }: { value: FoodBaseUnit; onChange: (value: FoodBaseUnit) => void }) {
  const field = useHealthField("baseUnit");
  return (
    <ChoiceGroup
      name="baseUnit"
      legend="Measured in"
      variant="pill"
      columns={2}
      value={value}
      onValueChange={onChange}
      options={FOOD_BASE_UNIT_VALUES.map((unit) => ({
        value: unit,
        label: unit === "g" ? "Grams (solids)" : "Millilitres (liquids)",
      }))}
      error={field.error}
      errorId={`${field.id}-error`}
    />
  );
}
