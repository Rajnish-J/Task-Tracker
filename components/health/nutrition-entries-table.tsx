"use client";

import * as React from "react";
import { format } from "date-fns";
import { Pencil, Utensils } from "lucide-react";

import { FoodEntryEditDialog, type EditableEntry } from "@/components/health/food-entry-edit-dialog";
import { FoodEntryRow } from "@/components/health/food-entry-row";
import { HealthAddButton } from "@/components/health/health-add-button";
import { MealLogDialog } from "@/components/health/meal-log-dialog";
import { useHealthDeepLink } from "@/components/health/use-health-deep-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MEAL_TYPE_LABELS } from "@/lib/health/constants";
import { formatTimeOfDay, parseIsoDate } from "@/lib/health/dates";
import { formatNutrientValue } from "@/lib/health/food-format";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import type { NutrientKey } from "@/lib/health/nutrients";
import { pickNutrients } from "@/lib/health/nutrients";
import type { MealForEdit, NutritionDayGroup, NutritionMealGroup } from "@/lib/health/nutrition";

// Every entry in the range, grouped by date (newest first) and then by meal
// in day order (spec 5 HT-NUTRI-03). Rows open the row editor; each meal can
// be edited as a whole in the composer. `?entry=<id>` opens that entry's
// editor directly.

function dayHeading(date: string): string {
  const parsed = parseIsoDate(date);
  if (!parsed) return date;
  // Build a local date with the same calendar day so format() never shifts it.
  return format(new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()), "EEE, MMM d");
}

function toMealForEdit(date: string, meal: NutritionMealGroup<EditableEntry>): MealForEdit {
  return {
    id: meal.id,
    logDate: date,
    loggedAt: meal.loggedAt,
    mealType: meal.mealType,
    notes: meal.notes,
    entries: meal.entries.map((entry) => ({
      entryId: entry.id,
      quantity: entry.quantity,
      unit: entry.unit,
      foodName: entry.foodName,
      brand: entry.brand,
      food: entry.food,
      snapshot: { ...pickNutrients(entry), quantityInBase: entry.quantityInBase },
    })),
  };
}

export function NutritionEntriesTable({
  days,
  nutrient,
  unit,
  today,
  recentFoods,
  rangeLabel,
  timeZone = null,
}: {
  days: NutritionDayGroup<EditableEntry>[];
  nutrient: NutrientKey;
  unit: string;
  today: string;
  recentFoods: FoodSearchResult[];
  rangeLabel: string;
  timeZone?: string | null;
}) {
  const [entryParam, clearEntryParam] = useHealthDeepLink("entry");
  const [editing, setEditing] = React.useState<EditableEntry | null>(null);
  const [editingMeal, setEditingMeal] = React.useState<MealForEdit | null>(null);

  const byId = React.useMemo(() => {
    const map = new Map<string, EditableEntry>();
    for (const day of days) for (const meal of day.meals) for (const entry of meal.entries) map.set(entry.id, entry);
    return map;
  }, [days]);

  // `?entry=<id>` opens that row's editor (when it's in the range).
  const linked = entryParam ? (byId.get(entryParam) ?? null) : null;
  const editorEntry = editing ?? linked;
  const entryCount = byId.size;

  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Entries</CardTitle>
        <CardDescription>
          {entryCount === 0
            ? `Nothing logged · ${rangeLabel}.`
            : `${entryCount} food${entryCount === 1 ? "" : "s"} logged · ${rangeLabel}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {days.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:bg-amber-400/15 dark:text-amber-400">
              <Utensils className="size-5" />
            </span>
            <p className="text-sm font-medium">Log your first meal</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Add what you ate and the totals, chart and targets here fill in.
            </p>
            <HealthAddButton kind="food" />
          </div>
        ) : (
          days.map((day) => (
            <section key={day.date} aria-labelledby={`day-${day.date}`} className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 border-b pb-1.5">
                <h3 id={`day-${day.date}`} className="flex-1 text-sm font-semibold">
                  {dayHeading(day.date)}
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatNutrientValue(nutrient, day.totals[nutrient])} {unit}
                </span>
                {/* Log straight into this day. */}
                <HealthAddButton
                  kind="food"
                  defaults={{ logDate: day.date }}
                  label={`Add food to ${dayHeading(day.date)}`}
                  iconOnly
                  variant="ghost"
                  size="icon-xs"
                  className="self-center"
                />
              </div>
              {day.meals.map((meal) => (
                <div key={meal.id} className="rounded-xl border bg-muted/20 px-3 py-1">
                  <div className="flex items-center gap-2 pt-1.5">
                    <h4 className="flex-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {MEAL_TYPE_LABELS[meal.mealType]}
                      <time dateTime={meal.loggedAt} className="ml-2 font-normal normal-case tabular-nums">
                        {formatTimeOfDay(meal.loggedAt, timeZone)}
                      </time>
                      <span className="ml-2 font-normal normal-case tabular-nums">
                        {formatNutrientValue(nutrient, meal.totals[nutrient])} {unit}
                      </span>
                    </h4>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setEditingMeal(toMealForEdit(day.date, meal))}
                      aria-label={`Edit ${MEAL_TYPE_LABELS[meal.mealType].toLowerCase()} on ${dayHeading(day.date)}`}
                    >
                      <Pencil />
                      Edit meal
                    </Button>
                  </div>
                  {meal.notes ? <p className="text-xs text-muted-foreground italic">{meal.notes}</p> : null}
                  <ul className="divide-y">
                    {meal.entries.map((entry) => (
                      <FoodEntryRow key={entry.id} entry={entry} nutrient={nutrient} unit={unit} onEdit={setEditing} />
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))
        )}
      </CardContent>

      <FoodEntryEditDialog
        entry={editorEntry}
        open={editorEntry !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          if (entryParam) clearEntryParam();
        }}
      />
      {editingMeal ? (
        <MealLogDialog
          key={editingMeal.id}
          today={today}
          recentFoods={recentFoods}
          meal={editingMeal}
          trigger={null}
          open
          onOpenChange={(open) => !open && setEditingMeal(null)}
        />
      ) : null}
    </Card>
  );
}
