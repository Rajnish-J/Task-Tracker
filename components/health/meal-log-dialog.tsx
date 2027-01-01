"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, History, Pencil, Plus, Trash2, Utensils, Zap } from "lucide-react";
import { toast } from "sonner";

import { createMeal, getLastMeal, updateMeal } from "@/app/health-actions";
import { ChoiceGroup } from "@/components/health/choice-group";
import { CustomFoodDialog, EditFoodDialog } from "@/components/health/custom-food-dialog";
import { LogDatePicker } from "@/components/health/log-date-picker";
import { LogTimeField, logTimeIssue, logTimeToSend, useLogTime } from "@/components/health/log-time-field";
import { DialogBackButton } from "@/components/health/dialog-back-button";
import { FoodQuantityInput, type FoodQuantityValue } from "@/components/health/food-quantity-input";
import { FoodSearchCombobox } from "@/components/health/food-search-combobox";
import { FieldMessage } from "@/components/health/health-form";
import { focusFirstInvalid, HealthFormErrors } from "@/components/health/health-form-errors";
import { QuickFoodDialog } from "@/components/health/quick-food-dialog";
import { RepeatMealsButton } from "@/components/health/repeat-meals-button";
import { SaveQuickFoodsDialog, type QuickFoodToSave } from "@/components/health/save-quick-foods-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import type { ScaledNutrients } from "@/lib/health/calculations";
import {
  defaultMealType,
  HEALTH_LIMITS,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_VALUES,
  type FoodEntryUnit,
  type MealType,
} from "@/lib/health/constants";
import { countLabel, HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { formatNutrientValue } from "@/lib/health/food-format";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { snapshotFood, type MealForEdit } from "@/lib/health/nutrition";
import { quickFoodResult } from "@/lib/health/quick-food";
import { timeOfDayIn } from "@/lib/health/dates";
import type { FieldErrors, FoodItemValues } from "@/lib/health/validation";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// Log one meal with any number of foods (spec 5 HT-NUTRI-01), or edit one.
// Each row is the spec 4 combobox + quantity input; the footer keeps a
// running total. The browser only previews nutrients: the server action
// recomputes every value from the catalog and ignores anything else.

const NUTRITION = HEALTH_LIMITS.nutrition;

type Row = {
  rowId: string;
  // Existing entry (edit mode).
  entryId?: string;
  food: FoodSearchResult | null;
  // Quick-added: `food` is a stand-in and these values are what gets logged.
  quick?: FoodItemValues;
  // The entry's food isn't in the catalog: only its quantity can change.
  removed?: { units: FoodEntryUnit[] };
  initial?: { quantity: number; unit: FoodEntryUnit };
  value: { quantity: number; unit: FoodEntryUnit; scaled: ScaledNutrients } | null;
};

type Action =
  | { type: "add" }
  | { type: "remove"; rowId: string }
  | { type: "food"; rowId: string; food: FoodSearchResult | null }
  | { type: "quick"; rowId: string | null; food: FoodItemValues }
  | { type: "value"; rowId: string; value: FoodQuantityValue }
  // A food was edited: every row using it takes the new values and keeps its
  // quantity (the preview recomputes).
  | { type: "refreshFood"; food: FoodSearchResult }
  | { type: "reset"; rows: Row[] };

const newRow = (): Row => ({ rowId: crypto.randomUUID(), food: null, value: null });

function rowsReducer(rows: Row[], action: Action): Row[] {
  switch (action.type) {
    case "add":
      return rows.length >= NUTRITION.maxEntriesPerMeal ? rows : [...rows, newRow()];
    case "remove":
      return rows.filter((row) => row.rowId !== action.rowId);
    case "food":
      return rows.map((row) =>
        row.rowId === action.rowId
          ? // A recent food starts at the quantity last logged (HT-ADD-04).
            { ...row, food: action.food, quick: undefined, removed: undefined, initial: action.food?.lastUsed, value: null }
          : row,
      );
    case "quick": {
      const filled = (row: Row): Row => ({
        ...row,
        food: quickFoodResult(action.food, crypto.randomUUID()),
        quick: action.food,
        removed: undefined,
        initial: undefined,
        value: null,
      });
      // From the button: the first empty row, or a new one.
      const rowId = action.rowId ?? rows.find((row) => !row.food)?.rowId;
      if (rowId) return rows.map((row) => (row.rowId === rowId ? filled(row) : row));
      return rows.length >= NUTRITION.maxEntriesPerMeal ? rows : [...rows, filled(newRow())];
    }
    case "refreshFood":
      return rows.map((row) =>
        row.food?.id === action.food.id && !row.removed
          ? { ...row, food: { ...action.food, lastUsed: row.food.lastUsed }, value: null }
          : row,
      );
    case "value":
      return rows.map((row) =>
        row.rowId === action.rowId && row.food?.id === action.value.food.id
          ? { ...row, value: { quantity: action.value.quantity, unit: action.value.unit, scaled: action.value.scaled } }
          : row,
      );
    case "reset":
      return action.rows;
  }
}

function rowsFromMeal(meal: MealForEdit | undefined): Row[] {
  if (!meal || meal.entries.length === 0) return [newRow()];
  return meal.entries.map((entry) => {
    const initial = { quantity: entry.quantity, unit: entry.unit };
    if (entry.food) return { rowId: crypto.randomUUID(), entryId: entry.entryId, food: entry.food, initial, value: null };
    const stand = snapshotFood({ ...entry, id: entry.entryId });
    return {
      rowId: crypto.randomUUID(),
      entryId: entry.entryId,
      food: stand.food,
      removed: { units: stand.units },
      initial,
      value: null,
    };
  });
}

// "Repeat last meal": the earlier meal's foods as new rows, at the same
// quantities. Foods that left the catalog can't be logged again and are
// skipped.
function rowsFromEarlierMeal(meal: MealForEdit): { rows: Row[]; skipped: number } {
  const rows: Row[] = [];
  for (const entry of meal.entries) {
    if (!entry.food) continue;
    rows.push({
      rowId: crypto.randomUUID(),
      food: entry.food,
      initial: { quantity: entry.quantity, unit: entry.unit },
      value: null,
    });
  }
  return { rows, skipped: meal.entries.length - rows.length };
}

function isRowValid(row: Row): boolean {
  return Boolean(row.food && row.value?.scaled.ok);
}

function rowKey(row: Row): string | null {
  return row.food && row.value ? `${row.food.id}|${row.value.quantity}|${row.value.unit}` : null;
}

const TOTALS = [
  { key: "calories", label: "kcal" },
  { key: "proteinG", label: "P" },
  { key: "carbsG", label: "C" },
  { key: "fatG", label: "F" },
  { key: "sugarG", label: "Sugar" },
  { key: "fiberG", label: "Fiber" },
] as const;

export function MealLogDialog({
  today,
  recentFoods = [],
  meal,
  open: openProp,
  onOpenChange,
  onOpenChangeComplete,
  onBack,
  defaultLogDate,
  trigger,
}: {
  today: string;
  recentFoods?: FoodSearchResult[];
  // A page's preset date for a new meal (applied on open); today otherwise.
  defaultLogDate?: string;
  // Edit mode: hydrate from this meal.
  meal?: MealForEdit;
  // Controlled mode (the add provider, an edit row); otherwise the trigger
  // opens it.
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  // Shows a back arrow that returns to the dashboard chooser.
  onBack?: () => void;
  // null renders no trigger (the dialog is opened from elsewhere).
  trigger?: React.ReactElement | null;
}) {
  const router = useRouter();
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = openProp ?? innerOpen;

  const [rows, dispatch] = React.useReducer(rowsReducer, meal, rowsFromMeal);
  const [logDate, setLogDate] = React.useState(meal?.logDate ?? defaultLogDate ?? today);
  const [mealType, setMealType] = React.useState<MealType>(meal?.mealType ?? defaultMealType(new Date().getHours()));
  const [notes, setNotes] = React.useState(meal?.notes ?? "");
  // When it was eaten (spec 11 HT-FIX-01): an edit starts at the meal's time.
  const logTime = useLogTime();
  const time = logTimeToSend(logTime, logDate, today);
  const timeProblem = logTimeIssue(time, logDate, today);
  const [dirty, setDirty] = React.useState(false);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const formRef = React.useRef<HTMLFormElement>(null);
  // After a failed save, move focus to the first field that needs fixing.
  React.useEffect(() => {
    if (Object.keys(errors).length > 0) focusFirstInvalid(formRef.current);
  }, [errors]);
  // What "Discard" does once confirmed: close, or go back to the chooser.
  const [confirmDiscard, setConfirmDiscard] = React.useState<"close" | "back" | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [custom, setCustom] = React.useState<{ rowId: string; name: string } | null>(null);
  const [quick, setQuick] = React.useState<{ rowId: string | null; name: string } | null>(null);
  // Quick foods of the meal just saved, while asking whether to keep them.
  // The composer stays mounted underneath until that is answered.
  const [toSave, setToSave] = React.useState<{ foods: QuickFoodToSave[]; thenClose: boolean } | null>(null);
  // The food whose nutrients are being edited from a row. The id outlives the
  // dialog's close animation, so its content doesn't change while closing.
  const [editingFoodId, setEditingFoodId] = React.useState<string | null>(null);
  const [editingOpen, setEditingOpen] = React.useState(false);
  const [recent, setRecent] = React.useState(recentFoods);

  // Fresh state on every open (render-time adjustment, not an effect).
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      dispatch({ type: "reset", rows: rowsFromMeal(meal) });
      setLogDate(meal?.logDate ?? defaultLogDate ?? today);
      setMealType(meal?.mealType ?? defaultMealType(new Date().getHours()));
      setNotes(meal?.notes ?? "");
      logTime.reset(meal ? timeOfDayIn(new Date(meal.loggedAt)) : undefined);
      setDirty(false);
      setErrors({});
      setRecent(recentFoods);
    }
  }

  function setOpen(next: boolean) {
    if (openProp === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  }

  function finishQuickFoods() {
    const close = toSave?.thenClose;
    setToSave(null);
    if (close) setOpen(false);
  }

  function requestClose() {
    if (dirty && !pending) setConfirmDiscard("close");
    else setOpen(false);
  }

  // Going back drops the composed meal, so it asks first like closing does.
  function requestBack() {
    if (!onBack || pending) return;
    if (dirty) setConfirmDiscard("back");
    else onBack();
  }

  function update(action: Action) {
    setDirty(true);
    dispatch(action);
  }

  const [loadingLast, setLoadingLast] = React.useState(false);

  // Keeps the foods already picked and adds the last meal of this type after
  // them (within the per-meal limit).
  async function repeatLastMeal() {
    if (loadingLast) return;
    setLoadingLast(true);
    try {
      const result = await getLastMeal(mealType);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      const label = MEAL_TYPE_LABELS[mealType].toLowerCase();
      if (!result.data) {
        toast.info(`There's no earlier ${label} to repeat yet.`);
        return;
      }
      const { rows: copied, skipped } = rowsFromEarlierMeal(result.data);
      if (copied.length === 0) {
        toast.info(`The foods in your last ${label} are no longer in the catalog.`);
        return;
      }
      const kept = rows.filter((row) => row.food);
      update({ type: "reset", rows: [...kept, ...copied].slice(0, NUTRITION.maxEntriesPerMeal) });
      if (skipped > 0) {
        toast.warning(`${skipped} food${skipped === 1 ? " was" : "s were"} left out`, {
          description: "They aren't in your foods or the catalog.",
        });
      }
    } catch (error) {
      if (isRedirectError(error)) throw error;
      toast.error("Couldn't load your last meal. Please try again.");
    } finally {
      setLoadingLast(false);
    }
  }

  function selectFood(rowId: string, food: FoodSearchResult | null) {
    update({ type: "food", rowId, food });
    if (food) setRecent((prev) => [food, ...prev.filter((item) => item.id !== food.id)].slice(0, 5));
  }

  const duplicates = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const key = rowKey(row);
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [rows]);

  const totals = React.useMemo(() => {
    const sum: Record<(typeof TOTALS)[number]["key"], number> = {
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      sugarG: 0,
      fiberG: 0,
    };
    for (const row of rows) {
      const scaled = row.value?.scaled;
      if (!scaled?.ok) continue;
      for (const { key } of TOTALS) sum[key] += scaled[key] ?? 0;
    }
    return sum;
  }, [rows]);

  const validRows = rows.filter(isRowValid);
  const canSave = !pending && rows.length > 0 && validRows.length === rows.length && logDate !== "" && logDate <= today && !timeProblem;

  // "Save and add another" keeps the composer open on the same date and meal
  // with empty rows (HT-ADD-05); plain Save closes it.
  function submit({ another = false }: { another?: boolean } = {}) {
    if (!canSave) return;
    const formData = new FormData();
    if (meal) formData.set("mealLogId", meal.id);
    formData.set("logDate", logDate);
    if (time) formData.set("time", time);
    formData.set("mealType", mealType);
    formData.set("notes", notes);
    formData.set(
      "entries",
      JSON.stringify(
        rows.map((row) => ({
          rowId: row.rowId,
          // A quick food replaces the row's old entry with a new one.
          ...(row.entryId && !row.quick ? { entryId: row.entryId } : {}),
          ...(row.quick ? { quickFood: row.quick } : row.removed ? {} : { foodItemId: row.food?.id }),
          quantity: row.value?.quantity,
          unit: row.value?.unit,
        })),
      ),
    );

    startTransition(async () => {
      try {
        const result = meal ? await updateMeal(formData) : await createMeal(formData);
        if (!result.ok) {
          if (result.code === "unknown") {
            toast.error(result.message, { action: { label: "Retry", onClick: () => submit({ another }) } });
            return;
          }
          setErrors(result.fieldErrors);
          // A message under a field is enough; toast only form-level problems.
          if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
          return;
        }
        const description = `${countLabel(result.data.entryCount, "food")} · ${MEAL_TYPE_LABELS[mealType]}`;
        toast.success(
          meal ? HEALTH_FEEDBACK.mealUpdated : result.data.duplicate ? HEALTH_FEEDBACK.mealAlreadySaved : HEALTH_FEEDBACK.mealLogged,
          { description },
        );
        setDirty(false);
        const keepOpen = another && !meal;
        const quickFoods = result.data.quickEntries.flatMap(({ rowId, entryId }) => {
          const food = rows.find((row) => row.rowId === rowId)?.quick;
          return food ? [{ entryId, food }] : [];
        });
        if (quickFoods.length > 0) setToSave({ foods: quickFoods, thenClose: !keepOpen });
        if (keepOpen) {
          dispatch({ type: "reset", rows: [newRow()] });
          setNotes("");
          setErrors({});
        } else if (quickFoods.length === 0) {
          setOpen(false);
        }
        router.refresh();
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error(networkFailure("save the meal"), {
          action: { label: "Retry", onClick: () => submit({ another }) },
        });
      }
    });
  }

  const title = meal ? `Edit ${MEAL_TYPE_LABELS[meal.mealType].toLowerCase()}` : "Log a meal";

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : requestClose())}
        onOpenChangeComplete={onOpenChangeComplete}
      >
        {trigger === null ? null : (
          <DialogTrigger
            render={
              trigger ?? (
                <Button size="sm">
                  <Plus />
                  Add food
                </Button>
              )
            }
          />
        )}
        <DialogContent
          className={cn(
            "flex max-h-[92dvh] flex-col gap-0 p-0 sm:max-w-2xl",
            // Phones: a full-height sheet.
            "max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none",
          )}
        >
          <DialogHeader className="border-b p-4">
            <DialogTitle className="flex items-center gap-2">
              {onBack ? <DialogBackButton onClick={requestBack} /> : null}
              <Utensils className="size-4 text-muted-foreground" />
              {title}
            </DialogTitle>
            <DialogDescription>
              Search the catalog for each food and set how much you had. Nutrition is calculated when you save.
            </DialogDescription>
          </DialogHeader>

          <form
            ref={formRef}
            id="meal-log-form"
            className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <HealthFormErrors errors={errors} />
            <div className="grid gap-4 sm:grid-cols-[minmax(0,19rem)_1fr]">
              <div className="grid grid-cols-[1fr_7rem] items-start gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="meal-log-date" className="text-sm font-medium">
                    Date
                  </label>
                  <LogDatePicker
                    id="meal-log-date"
                    value={logDate}
                    today={today}
                    onValueChange={(value) => {
                      setDirty(true);
                      setLogDate(value);
                    }}
                    aria-invalid={Boolean(errors.logDate) || logDate > today}
                    aria-describedby={errors.logDate ? "meal-log-date-error" : undefined}
                  />
                  <FieldMessage
                    id="meal-log-date"
                    error={errors.logDate ?? (logDate > today ? "The date can't be in the future." : undefined)}
                  />
                </div>
                <LogTimeField
                  id="meal-log-time"
                  isToday={logDate === today}
                  value={logTime.time}
                  onChange={(value) => {
                    setDirty(true);
                    logTime.setTime(value);
                    if (errors.time) {
                      setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== "time")));
                    }
                  }}
                  error={errors.time ?? timeProblem}
                />
              </div>
              <ChoiceGroup
                name="mealType"
                legend="Meal"
                variant="pill"
                columns={4}
                value={mealType}
                onValueChange={(value) => {
                  setDirty(true);
                  setMealType(value);
                }}
                options={MEAL_TYPE_VALUES.map((value) => ({ value, label: MEAL_TYPE_LABELS[value] }))}
                error={errors.mealType}
                errorId="meal-log-type-error"
              />
            </div>

            <fieldset className="space-y-3">
              <legend className="mb-2 text-sm font-medium">Foods</legend>
              <ol className="space-y-3">
                {rows.map((row, index) => {
                  const key = rowKey(row);
                  const count = key ? (duplicates.get(key) ?? 0) : 0;
                  return (
                    <li key={row.rowId} className="space-y-3 rounded-xl border bg-muted/20 p-3">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <label htmlFor={`meal-row-${row.rowId}`} className="sr-only">
                            Food {index + 1}
                          </label>
                          {row.removed ? (
                            <p
                              id={`meal-row-${row.rowId}`}
                              className="flex h-9 items-center gap-2 rounded-lg border bg-background px-3 text-sm"
                            >
                              <span className="truncate font-medium">{row.food?.name}</span>
                              <Badge variant="outline" className="shrink-0 text-[10px]">
                                Not in your foods
                              </Badge>
                            </p>
                          ) : (
                            <FoodSearchCombobox
                              id={`meal-row-${row.rowId}`}
                              value={row.food}
                              onSelect={(food) => selectFood(row.rowId, food)}
                              recentFoods={recent}
                              onCreateCustom={(name) => setCustom({ rowId: row.rowId, name })}
                              onQuickAdd={(name) => setQuick({ rowId: row.rowId, name })}
                              autoFocus={!meal && index === rows.length - 1 && index > 0}
                              aria-invalid={Boolean(errors.entries) && !row.food}
                            />
                          )}
                        </div>
                        {row.food && !row.removed && !row.quick ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="mt-0.5 shrink-0"
                            aria-label={`Edit nutrients of ${row.food.name}`}
                            title="Edit nutrients"
                            onClick={() => {
                              setEditingFoodId(row.food?.id ?? null);
                              setEditingOpen(true);
                            }}
                          >
                            <Pencil />
                          </Button>
                        ) : null}
                        {row.quick ? (
                          <Badge variant="secondary" className="mt-2 shrink-0">
                            Quick add
                          </Badge>
                        ) : null}
                        {count > 1 ? (
                          <Badge variant="secondary" className="mt-2 shrink-0 tabular-nums" title="Identical rows">
                            {count}×
                          </Badge>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="mt-0.5 shrink-0"
                          aria-label={`Remove ${row.food?.name ?? `food ${index + 1}`}`}
                          disabled={rows.length === 1 && !row.food}
                          onClick={() =>
                            rows.length === 1 ? update({ type: "reset", rows: [newRow()] }) : update({ type: "remove", rowId: row.rowId })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                      {row.food ? (
                        <FoodQuantityInput
                          key={row.food.id}
                          food={row.food}
                          initial={row.initial}
                          units={row.removed?.units}
                          idPrefix={`meal-row-${row.rowId}`}
                          compact
                          onChange={(value) => {
                            if (
                              row.value &&
                              (row.value.quantity !== value.quantity || row.value.unit !== value.unit)
                            ) {
                              setDirty(true);
                            }
                            dispatch({ type: "value", rowId: row.rowId, value });
                          }}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => update({ type: "add" })}
                  disabled={rows.length >= NUTRITION.maxEntriesPerMeal}
                >
                  <Plus />
                  Add another food
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuick({ rowId: null, name: "" })}
                  disabled={rows.length >= NUTRITION.maxEntriesPerMeal && rows.every((row) => row.food)}
                >
                  <Zap />
                  Quick add food
                </Button>
                {meal ? null : (
                  <Button type="button" variant="ghost" size="sm" onClick={() => void repeatLastMeal()} disabled={loadingLast}>
                    <History />
                    {loadingLast ? "Loading..." : `Repeat last ${MEAL_TYPE_LABELS[mealType].toLowerCase()}`}
                  </Button>
                )}
                {/* Nothing composed yet: copy a whole day instead. */}
                {meal || dirty ? null : (
                  <RepeatMealsButton today={today} toDate={logDate} variant="ghost" onRepeated={() => setOpen(false)} />
                )}
              </div>
              {errors.entries ? (
                <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="size-4 shrink-0" />
                  {errors.entries}
                </p>
              ) : null}
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor="meal-log-notes" className="text-sm font-medium">
                Notes <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Textarea
                id="meal-log-notes"
                rows={2}
                maxLength={NUTRITION.notesMaxLength}
                value={notes}
                placeholder="Homemade, at a restaurant…"
                onChange={(event) => {
                  setDirty(true);
                  setNotes(event.target.value);
                }}
                aria-invalid={Boolean(errors.notes)}
                aria-describedby={errors.notes ? "meal-log-notes-error" : undefined}
              />
              <FieldMessage
                id="meal-log-notes"
                error={errors.notes}
                hint={`${notes.length}/${NUTRITION.notesMaxLength}`}
              />
            </div>
          </form>

          <DialogFooter className="m-0 shrink-0 flex-col gap-3 rounded-b-xl border-t bg-muted/40 p-4 sm:flex-col">
            <dl className="grid grid-cols-6 gap-1 text-center" aria-live="polite" aria-label="Meal totals">
              {TOTALS.map(({ key, label }) => (
                <div key={key} className="min-w-0">
                  <dt className="text-[11px] text-muted-foreground">{label}</dt>
                  <dd className="truncate text-sm font-semibold tabular-nums">
                    {formatNutrientValue(key, totals[key])}
                    {key === "calories" ? null : <span className="text-[11px] font-normal text-muted-foreground">g</span>}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={requestClose}>
                Cancel
              </Button>
              {meal ? null : (
                <Button type="button" variant="secondary" disabled={!canSave} onClick={() => submit({ another: true })}>
                  Save and add another
                </Button>
              )}
              <Button type="submit" form="meal-log-form" disabled={!canSave}>
                {pending ? "Saving..." : meal ? "Save changes" : "Save meal"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDiscard !== null} onOpenChange={(next) => !next && setConfirmDiscard(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Discard this meal?</DialogTitle>
            <DialogDescription>The foods you added haven&apos;t been saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Keep editing</DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const then = confirmDiscard;
                setConfirmDiscard(null);
                setDirty(false);
                if (then === "back") onBack?.();
                else setOpen(false);
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CustomFoodDialog
        open={custom !== null}
        onOpenChange={(next) => !next && setCustom(null)}
        initialName={custom?.name ?? ""}
        onCreated={(food) => {
          if (custom) selectFood(custom.rowId, food);
        }}
      />

      <QuickFoodDialog
        open={quick !== null}
        onOpenChange={(next) => !next && setQuick(null)}
        initialName={quick?.name ?? ""}
        onAdd={(food) => {
          if (quick) update({ type: "quick", rowId: quick.rowId, food });
        }}
      />

      {toSave ? <SaveQuickFoodsDialog foods={toSave.foods} onDone={finishQuickFoods} /> : null}

      <EditFoodDialog
        open={editingOpen}
        onOpenChange={setEditingOpen}
        foodId={editingFoodId ?? ""}
        onSaved={(food) => {
          update({ type: "refreshFood", food });
          setRecent((prev) => prev.map((item) => (item.id === food.id ? { ...food, lastUsed: item.lastUsed } : item)));
          router.refresh();
        }}
      />
    </>
  );
}
