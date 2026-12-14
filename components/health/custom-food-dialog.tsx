"use client";

import * as React from "react";
import { ChevronDown, Info, Loader2, Pencil, Plus, Trash2, Utensils } from "lucide-react";

import { createCustomFood, getFoodForEdit, updateFood } from "@/app/health-actions";
import { ChoiceGroup } from "@/components/health/choice-group";
import { FieldMessage, HealthField, HealthForm, HealthSubmitButton, useHealthField, useHealthForm } from "@/components/health/health-form";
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
  FOOD_DIET_LABELS,
  FOOD_DIET_VALUES,
  HEALTH_LIMITS,
  type FoodBaseUnit,
  type FoodCategory,
} from "@/lib/health/constants";
import type { FoodDetail } from "@/lib/health/data";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { NUTRIENTS, type NutrientKey } from "@/lib/health/nutrients";

// The food form, in two modes (spec 4 HT-FOOD-05/06):
//   create  one of your own foods for a dish missing from the catalog; only
//           you see it
//   edit    correct a food's nutrients, servings and names. A catalog food is
//           shared, so the change is seen by everyone who logs it; meals
//           already logged keep the values they were saved with.
// Nutrition is entered per 100 g (or 100 ml), like every catalog row. A blank
// nutrient means "no data": the food's page hides it instead of showing 0.

const MAIN_NUTRIENTS: NutrientKey[] = ["calories", "proteinG", "carbsG", "sugarG", "fatG", "fiberG"];
const EXTRA_NUTRIENTS: NutrientKey[] = [
  "saturatedFatG",
  "transFatG",
  "sodiumMg",
  "potassiumMg",
  "calciumMg",
  "ironMg",
  "magnesiumMg",
  "zincMg",
  "vitaminAMcg",
  "vitaminCMg",
  "vitaminDMcg",
  "vitaminB12Mcg",
  "folateMcg",
];

const CATEGORY_ITEMS = FOOD_CATEGORY_VALUES.map((value) => ({ value, label: FOOD_CATEGORY_LABELS[value] }));

type DietChoice = "" | (typeof FOOD_DIET_VALUES)[number];
const DIET_OPTIONS: { value: DietChoice; label: string }[] = [
  { value: "", label: "Not set" },
  ...FOOD_DIET_VALUES.map((value) => ({ value, label: FOOD_DIET_LABELS[value] })),
];

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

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
  const formKey = useOpenCount(open);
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
        <FoodForm
          key={formKey}
          food={null}
          initialName={initialName}
          onSaved={(food) => {
            onOpenChange(false);
            onCreated(food);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// Edit an existing food. Pass the loaded `food` when the page already has it
// (the food details dialog); otherwise only `foodId`, and it's loaded on open.
export function EditFoodDialog({
  open,
  onOpenChange,
  foodId,
  food,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  foodId: string;
  food?: FoodDetail | null;
  onSaved?: (food: FoodSearchResult) => void;
}) {
  const formKey = useOpenCount(open);
  const loaded = useFoodForEdit(food ? null : foodId || null, open, formKey);
  const shown = food ?? loaded.food;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="size-4 text-muted-foreground" />
            Edit food
          </DialogTitle>
          <DialogDescription>
            Nutrition per 100 g, or per 100 ml for liquids. Leave a nutrient blank if you don&apos;t know it.
          </DialogDescription>
        </DialogHeader>
        {shown ? (
          <FoodForm
            key={`${shown.id}-${formKey}`}
            food={shown}
            onSaved={(saved) => {
              onOpenChange(false);
              onSaved?.(saved);
            }}
          />
        ) : loaded.error ? (
          <p role="alert" className="py-6 text-center text-sm text-destructive">
            {loaded.error}
          </p>
        ) : (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Loading food…
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

// Bumps on every open, so the form remounts with fresh defaults.
function useOpenCount(open: boolean): number {
  const [count, setCount] = React.useState(0);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setCount((value) => value + 1);
  }
  return count;
}

// Loads a food's full details for the edit form, once per open, so reopening
// after a save shows the saved values. A result is only used for the id it
// was loaded for; while the dialog closes, the last one stays on screen.
type LoadedFood = { id: string; openCount: number; food: FoodDetail | null; error: string | null };

function useFoodForEdit(
  foodId: string | null,
  open: boolean,
  openCount: number,
): { food: FoodDetail | null; error: string | null } {
  const [result, setResult] = React.useState<LoadedFood | null>(null);
  const fresh = result && result.id === foodId && result.openCount === openCount ? result : null;
  const current = fresh ?? (!open && result?.id === foodId ? result : null);

  React.useEffect(() => {
    if (!open || !foodId || fresh) return;
    let cancelled = false;
    const done = (food: FoodDetail | null, error: string | null) => {
      if (!cancelled) setResult({ id: foodId, openCount, food, error });
    };
    getFoodForEdit(foodId)
      .then((response) => (response.ok ? done(response.data, null) : done(null, response.message)))
      .catch(() => done(null, "Couldn't load this food. Try again."));
    return () => {
      cancelled = true;
    };
  }, [open, foodId, openCount, fresh]);

  return { food: current?.food ?? null, error: current?.error ?? null };
}

// ---------------------------------------------------------------------------
// Form
// ---------------------------------------------------------------------------

function FoodForm({
  food,
  initialName = "",
  onSaved,
}: {
  // null creates a new custom food.
  food: FoodDetail | null;
  initialName?: string;
  onSaved: (food: FoodSearchResult) => void;
}) {
  const editing = food !== null;
  return (
    <HealthForm
      action={editing ? updateFood : createCustomFood}
      idPrefix={editing ? "edit-food" : "custom-food"}
      actionLabel={editing ? "save this food" : "create this food"}
      successMessage={(saved) => (editing ? `${saved.name} updated` : `${saved.name} added to your foods`)}
      onSuccess={onSaved}
      className="space-y-4"
    >
      {editing ? <input type="hidden" name="foodItemId" value={food.id} /> : null}
      <FoodFields food={food} initialName={initialName} />
      {editing ? (
        <p className="flex gap-2 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {food.isCustom
              ? "Only you see this food."
              : "This is a shared catalog food: your changes are seen by everyone who logs it."}{" "}
            Meals already logged keep the values they were saved with.
          </span>
        </p>
      ) : null}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <HealthSubmitButton pendingLabel={editing ? "Saving..." : "Creating..."}>
          {editing ? "Save changes" : "Create food"}
        </HealthSubmitButton>
      </DialogFooter>
    </HealthForm>
  );
}

function FoodFields({ food, initialName }: { food: FoodDetail | null; initialName: string }) {
  const [baseUnit, setBaseUnit] = React.useState<FoodBaseUnit>(food?.baseUnit ?? "g");
  const limits = HEALTH_LIMITS.food;
  const provided = new Set(food?.providedNutrients ?? []);
  // Open "More nutrients" straight away when the food already has some.
  const [showMore, setShowMore] = React.useState(EXTRA_NUTRIENTS.some((key) => provided.has(key)));
  const defaultFor = (key: NutrientKey) => (food && provided.has(key) ? String(food.nutrients[key]) : "");

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <HealthField name="name" label="Name" className="sm:col-span-2">
          {(props) => (
            <Input
              {...props}
              required
              autoFocus={!food}
              maxLength={limits.nameMaxLength}
              defaultValue={food?.name ?? initialName}
              placeholder="Mom's rajma"
            />
          )}
        </HealthField>
        <HealthField name="brand" label={<Optional>Brand</Optional>}>
          {(props) => <Input {...props} maxLength={limits.brandMaxLength} defaultValue={food?.brand ?? ""} placeholder="Homemade" />}
        </HealthField>
        <CategoryField defaultValue={food?.category ?? "other"} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <BaseUnitField value={baseUnit} onChange={setBaseUnit} />
        <DietField defaultValue={food?.diet ?? ""} />
      </div>

      <ServingsField baseUnit={baseUnit} initial={food?.servings ?? fallbackServings(food)} />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Nutrition per 100 {baseUnit}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {MAIN_NUTRIENTS.map((key) => (
            <NutrientField key={key} nutrient={key} required={key === "calories"} defaultValue={defaultFor(key)} />
          ))}
        </div>
        <button
          type="button"
          aria-expanded={showMore}
          onClick={() => setShowMore((value) => !value)}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={showMore ? "size-3.5 rotate-180 transition-transform" : "size-3.5 transition-transform"} />
          Fats, vitamins & minerals
        </button>
        {/* Hidden rather than unmounted so typed values still post. */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" hidden={!showMore}>
          {EXTRA_NUTRIENTS.map((key) => (
            <NutrientField key={key} nutrient={key} defaultValue={defaultFor(key)} />
          ))}
        </div>
      </fieldset>

      <HealthField name="aliases" label={<Optional>Also known as</Optional>} hint="Separate names with commas. They help search find it.">
        {(props) => <Input {...props} defaultValue={food?.aliases.join(", ") ?? ""} placeholder="rajma chawal, kidney beans" />}
      </HealthField>
    </>
  );
}

// Foods from before named servings existed may still have a piece size.
function fallbackServings(food: FoodDetail | null) {
  if (!food?.servingSizeG) return [];
  return [{ label: food.servingLabel ?? "1 piece", amountG: food.servingSizeG }];
}

function Optional({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children} <span className="font-normal text-muted-foreground">(optional)</span>
    </>
  );
}

function NutrientField({ nutrient, required, defaultValue }: { nutrient: NutrientKey; required?: boolean; defaultValue: string }) {
  const info = NUTRIENTS[nutrient];
  return (
    <HealthField name={nutrient} label={<span className="text-xs font-medium text-muted-foreground">{info.label}</span>}>
      {(props) => (
        <UnitInput
          {...props}
          unit={info.unit === "mcg" ? "µg" : info.unit}
          step="any"
          min={0}
          max={info.max}
          required={required}
          defaultValue={defaultValue}
          placeholder={required ? "" : "—"}
        />
      )}
    </HealthField>
  );
}

function CategoryField({ defaultValue }: { defaultValue: FoodCategory }) {
  const field = useHealthField("category");
  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium" id={`${field.id}-label`}>
        Category
      </label>
      <Select name="category" items={CATEGORY_ITEMS} defaultValue={defaultValue}>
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
        label: unit === "g" ? "Grams" : "Millilitres",
      }))}
      error={field.error}
      errorId={`${field.id}-error`}
    />
  );
}

function DietField({ defaultValue }: { defaultValue: DietChoice }) {
  const field = useHealthField("diet");
  return (
    <ChoiceGroup<DietChoice>
      name="diet"
      legend="Diet"
      variant="pill"
      columns={3}
      defaultValue={defaultValue}
      options={DIET_OPTIONS}
      error={field.error}
      errorId={`${field.id}-error`}
    />
  );
}

// Named portions ("1 idli", "1 bowl"). Posted as JSON in one hidden field; the
// first one is the piece size used when logging in pieces.
type ServingRow = { key: number; label: string; amountG: string };

function ServingsField({ baseUnit, initial }: { baseUnit: FoodBaseUnit; initial: { label: string; amountG: number }[] }) {
  const { errors, idPrefix } = useHealthForm();
  const error = errors.servings;
  const nextKey = React.useRef(initial.length);
  const [rows, setRows] = React.useState<ServingRow[]>(() =>
    initial.map((serving, index) => ({ key: index, label: serving.label, amountG: String(serving.amountG) })),
  );
  const max = HEALTH_LIMITS.food.maxServings;
  const update = (key: number, patch: Partial<ServingRow>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  return (
    <fieldset className="space-y-2" aria-describedby={error ? `${idPrefix}-servings-error` : undefined}>
      <legend className="text-sm font-medium">
        Servings <span className="font-normal text-muted-foreground">(optional)</span>
      </legend>
      <p className="text-xs text-muted-foreground">The first serving is used when you log this food in pieces.</p>
      <input
        type="hidden"
        name="servings"
        value={JSON.stringify(rows.map((row) => ({ label: row.label, amountG: row.amountG })))}
      />
      {rows.length > 0 ? (
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li key={row.key} className="flex items-center gap-2">
              <Input
                aria-label={`Serving ${index + 1} label`}
                value={row.label}
                maxLength={HEALTH_LIMITS.food.servingLabelMaxLength}
                placeholder={index === 0 ? "1 idli" : "2 idlis"}
                onChange={(event) => update(row.key, { label: event.target.value })}
                aria-invalid={error ? true : undefined}
                className="h-9 flex-1"
              />
              <UnitInput
                aria-label={`Serving ${index + 1} amount`}
                unit={baseUnit}
                step="any"
                min={HEALTH_LIMITS.food.servingSize.min}
                value={row.amountG}
                placeholder="40"
                onChange={(event) => update(row.key, { amountG: event.target.value })}
                aria-invalid={error ? true : undefined}
                wrapperClassName="w-28 shrink-0"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove serving ${index + 1}`}
                onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {rows.length < max ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRows((current) => [...current, { key: nextKey.current++, label: "", amountG: "" }])}
        >
          <Plus />
          Add serving
        </Button>
      ) : null}
      <FieldMessage id={`${idPrefix}-servings`} error={error} />
    </fieldset>
  );
}
