"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search } from "lucide-react";

import { CustomFoodDialog, EditFoodDialog } from "@/components/health/custom-food-dialog";
import { FoodQuantityInput } from "@/components/health/food-quantity-input";
import { FoodSearchCombobox } from "@/components/health/food-search-combobox";
import { HealthSection } from "@/components/health/health-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FOOD_CATEGORY_LABELS, FOOD_DIET_LABELS } from "@/lib/health/constants";
import { kcalPer100, servingHint } from "@/lib/health/food-format";
import type { FoodSearchResult } from "@/lib/health/food-ranking";

// Search the catalog, pick a food, choose an amount and see its nutrition
// (spec 4 HT-FOOD-06), without logging anything. The meal composer
// (meal-log-dialog.tsx) uses the same combobox and quantity input.

const RECENT_LIMIT = 5;

export function FoodLookupPanel({ recentFoods }: { recentFoods: FoodSearchResult[] }) {
  const [selected, setSelected] = React.useState<FoodSearchResult | null>(null);
  const [recent, setRecent] = React.useState(recentFoods);
  const [customOpen, setCustomOpen] = React.useState(false);
  const [customName, setCustomName] = React.useState("");
  const [editOpen, setEditOpen] = React.useState(false);
  const router = useRouter();

  function select(food: FoodSearchResult | null) {
    setSelected(food);
    if (food) setRecent((prev) => [food, ...prev.filter((item) => item.id !== food.id)].slice(0, RECENT_LIMIT));
  }

  function openCustom(name: string) {
    setCustomName(name);
    setCustomOpen(true);
  }

  return (
    <HealthSection
      icon={Search}
      title="Find a food"
      description="Search the catalog and see the nutrition for any amount."
      contentClassName="space-y-4"
      action={
        <Button type="button" variant="outline" size="sm" onClick={() => openCustom("")}>
          <Plus />
          Custom food
        </Button>
      }
    >
      <div className="space-y-1.5">
        <label htmlFor="food-lookup-search" className="text-sm font-medium">
          Food
        </label>
        <FoodSearchCombobox
          id="food-lookup-search"
          value={selected}
          onSelect={select}
          recentFoods={recent}
          onCreateCustom={openCustom}
        />
      </div>

      {selected ? (
        <div className="space-y-4 rounded-xl border bg-muted/20 p-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-medium">
                <span className="truncate">
                  {selected.name}
                  {selected.brand ? <span className="font-normal text-muted-foreground"> · {selected.brand}</span> : null}
                </span>
                {selected.isCustom ? <Badge variant="secondary">Yours</Badge> : null}
              </p>
              <p className="text-xs text-muted-foreground">
                {FOOD_CATEGORY_LABELS[selected.category] ?? "Other"}
                {selected.diet ? ` · ${FOOD_DIET_LABELS[selected.diet]}` : ""}
                {servingHint(selected) ? ` · ${servingHint(selected)}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">{kcalPer100(selected.calories, selected.baseUnit)}</span>
              <Button type="button" variant="outline" size="xs" onClick={() => setEditOpen(true)}>
                <Pencil />
                Edit nutrients
              </Button>
            </div>
          </div>
          <FoodQuantityInput food={selected} idPrefix="food-lookup" />
        </div>
      ) : (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Type at least two letters, like “rot” or “dal”, then pick a food.
        </p>
      )}

      <CustomFoodDialog open={customOpen} onOpenChange={setCustomOpen} initialName={customName} onCreated={select} />
      {selected ? (
        <EditFoodDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          foodId={selected.id}
          onSaved={(food) => {
            setSelected(food);
            setRecent((prev) => prev.map((item) => (item.id === food.id ? food : item)));
            router.refresh();
          }}
        />
      ) : null}
    </HealthSection>
  );
}
