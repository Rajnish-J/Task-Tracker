"use client";

import * as React from "react";
import { BadgeCheck, Info } from "lucide-react";

import { ChoiceGroup } from "@/components/health/choice-group";
import { useHealthDeepLink } from "@/components/health/use-health-deep-link";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FOOD_CATEGORY_LABELS, HEALTH_LIMITS } from "@/lib/health/constants";
import type { FoodDetail } from "@/lib/health/data";
import { formatNutrientValue, servingHint } from "@/lib/health/food-format";
import { NUTRIENTS, type NutrientKey, type Nutrients } from "@/lib/health/nutrients";
import type { MicroReference } from "@/lib/health/nutrition";
import { cn } from "@/lib/utils";

// Every nutrient of one food, opened from the "All foods" list with
// ?food=<id>. Values are stored per 100 g (or ml); foods with a piece size can
// also be shown per serving. Micronutrients are compared with the daily
// reference intake for the user's sex and age (the same NIH/IOM references
// the Micronutrients page uses).

type Basis = "per100" | "serving";

const MACRO_ROWS: { key: NutrientKey; children?: NutrientKey[] }[] = [
  { key: "proteinG" },
  { key: "carbsG", children: ["sugarG", "fiberG"] },
  { key: "fatG", children: ["saturatedFatG", "transFatG"] },
];

const unitLabel = (unit: string) => (unit === "mcg" ? "µg" : unit);

function amount(key: NutrientKey, value: number): string {
  return `${formatNutrientValue(key, value)} ${unitLabel(NUTRIENTS[key].unit)}`;
}

function scaled(nutrients: Nutrients, factor: number): Nutrients {
  return Object.fromEntries(
    Object.entries(nutrients).map(([key, value]) => [key, value * factor]),
  ) as Nutrients;
}

export function FoodDetailDialog({ food, references }: { food: FoodDetail | null; references: MicroReference[] }) {
  const [, clear] = useHealthDeepLink("food");
  // Kept after the URL param is cleared so the dialog doesn't empty out while
  // its close animation runs.
  const [shown, setShown] = React.useState(food);
  const [open, setOpen] = React.useState(food !== null);
  const [lastId, setLastId] = React.useState(food?.id ?? null);
  if ((food?.id ?? null) !== lastId) {
    setLastId(food?.id ?? null);
    if (food) {
      setShown(food);
      setOpen(true);
    } else {
      setOpen(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) clear();
      }}
    >
      <DialogContent className="gap-0 p-0 sm:max-w-xl">
        {shown ? <FoodDetailBody key={shown.id} food={shown} references={references} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function FoodDetailBody({ food, references }: { food: FoodDetail; references: MicroReference[] }) {
  const [basis, setBasis] = React.useState<Basis>("per100");
  const serving = servingHint(food);
  const factor = basis === "serving" && food.servingSizeG ? food.servingSizeG / 100 : 1;
  const values = scaled(food.nutrients, factor);
  const basisLabel =
    basis === "serving" && serving ? serving : `100 ${food.baseUnit}`;

  const { kcalPerGram } = HEALTH_LIMITS.nutrition;
  const macroKcal = {
    proteinG: values.proteinG * kcalPerGram.protein,
    carbsG: values.carbsG * kcalPerGram.carbs,
    fatG: values.fatG * kcalPerGram.fat,
  };
  const macroKcalTotal = macroKcal.proteinG + macroKcal.carbsG + macroKcal.fatG;

  return (
    <>
      <DialogHeader className="border-b p-4 pr-12">
        <DialogTitle className="text-lg">{food.name}</DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-1.5">
          {food.brand ? <span>{food.brand}</span> : null}
          <Badge variant="outline">{FOOD_CATEGORY_LABELS[food.category]}</Badge>
          <Badge variant="outline" className="capitalize">
            {food.cuisine}
          </Badge>
          {food.isCustom ? <Badge variant="secondary">Your custom food</Badge> : null}
          {food.isVerified ? (
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
              <BadgeCheck />
              Verified
            </Badge>
          ) : null}
        </DialogDescription>
      </DialogHeader>

      <ScrollArea viewportClassName="max-h-[min(70vh,40rem)]">
        <div className="space-y-6 p-4">
          {food.servingSizeG ? (
            <ChoiceGroup<Basis>
              name="food-detail-basis"
              legend={<span className="sr-only">Show values</span>}
              variant="pill"
              columns={2}
              value={basis}
              onValueChange={setBasis}
              options={[
                { value: "per100", label: `Per 100 ${food.baseUnit}` },
                { value: "serving", label: `Per ${serving}` },
              ]}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              Values per 100 {food.baseUnit}. This food has no serving size, so it&apos;s logged by weight.
            </p>
          )}

          <section aria-labelledby="food-detail-energy" className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="food-detail-energy" className="text-sm font-medium">
                Energy
              </h3>
              <span className="text-xs text-muted-foreground">per {basisLabel}</span>
            </div>
            <p className="text-3xl font-semibold tabular-nums">
              {formatNutrientValue("calories", values.calories)}
              <span className="ml-1 text-base font-normal text-muted-foreground">kcal</span>
            </p>
            {macroKcalTotal > 0 ? (
              <div className="space-y-2">
                <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className="bg-sky-500" style={{ width: `${(macroKcal.proteinG / macroKcalTotal) * 100}%` }} />
                  <span className="bg-amber-500" style={{ width: `${(macroKcal.carbsG / macroKcalTotal) * 100}%` }} />
                  <span className="bg-rose-500" style={{ width: `${(macroKcal.fatG / macroKcalTotal) * 100}%` }} />
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {(
                    [
                      ["proteinG", "bg-sky-500"],
                      ["carbsG", "bg-amber-500"],
                      ["fatG", "bg-rose-500"],
                    ] as const
                  ).map(([key, color]) => (
                    <li key={key} className="flex items-center gap-1.5">
                      <span className={cn("size-2 rounded-full", color)} aria-hidden />
                      {NUTRIENTS[key].label} {Math.round((macroKcal[key] / macroKcalTotal) * 100)}% of kcal
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section aria-labelledby="food-detail-macros" className="space-y-2">
            <h3 id="food-detail-macros" className="text-sm font-medium">
              Macronutrients
            </h3>
            <dl className="divide-y rounded-xl border">
              {MACRO_ROWS.map((row) => (
                <div key={row.key} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <dt className="font-medium">{NUTRIENTS[row.key].label}</dt>
                    <dd className="tabular-nums">{amount(row.key, values[row.key])}</dd>
                  </div>
                  {row.children?.map((child) => (
                    <div
                      key={child}
                      className="mt-1 flex items-center justify-between gap-3 pl-3 text-xs text-muted-foreground"
                    >
                      <dt>{child === "sugarG" ? "of which sugar" : child === "fiberG" ? "Fiber" : NUTRIENTS[child].label}</dt>
                      <dd className="tabular-nums">{amount(child, values[child])}</dd>
                    </div>
                  ))}
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="food-detail-micros" className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="food-detail-micros" className="text-sm font-medium">
                Vitamins & minerals
              </h3>
              <span className="text-xs text-muted-foreground">% of your daily reference</span>
            </div>
            <ul className="divide-y rounded-xl border">
              {references.map((reference) => (
                <MicroRow key={reference.key} reference={reference} value={values[reference.key]} />
              ))}
            </ul>
          </section>

          <p className="flex gap-2 rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            <span>
              {food.isCustom ? "You entered these values." : `Source: ${food.source ?? "unknown"}`}
              {food.sourceRef ? ` · ${food.sourceRef}` : ""}. Catalog values are stored per 100 {food.baseUnit} and are
              estimates, not lab results. A 0 can also mean the source had no value for that nutrient.
            </span>
          </p>
        </div>
      </ScrollArea>
    </>
  );
}

function MicroRow({ reference, value }: { reference: MicroReference; value: number }) {
  // Sodium is shown against its upper limit, since "enough" is rarely the
  // concern; the others against the RDA.
  const base = reference.limitFirst && reference.upperLimit !== null ? reference.upperLimit : reference.rda;
  const pct = base > 0 ? (value / base) * 100 : 0;
  const tone = reference.limitFirst ? "bg-rose-500" : "bg-teal-500";

  return (
    <li className="space-y-1.5 px-3 py-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium">{reference.label}</span>
        <span className="tabular-nums">
          {amount(reference.key, value)}
          <span className="ml-2 inline-block w-12 text-right text-xs text-muted-foreground">
            {pct > 0 && pct < 1 ? "<1" : Math.round(pct)}%
          </span>
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={`${reference.label}, ${Math.round(pct)}% of ${reference.limitFirst ? "daily limit" : "daily reference"}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.round(pct))}
      >
        <span className={cn("block h-full rounded-full", tone)} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <p className="text-[11px] text-muted-foreground">
        {reference.limitFirst ? "Daily limit" : "Daily reference"}{" "}
        {new Intl.NumberFormat("en-US").format(base)} {unitLabel(reference.unit)}
      </p>
    </li>
  );
}
