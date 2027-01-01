"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { saveQuickFood } from "@/app/health-actions";
import { FieldMessage } from "@/components/health/health-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { countLabel, networkFailure } from "@/lib/health/feedback";
import { kcalPer100 } from "@/lib/health/food-format";
import type { FoodItemValues } from "@/lib/health/validation";
import { isRedirectError } from "@/lib/toast-action";

export type QuickFoodToSave = { entryId: string; food: FoodItemValues };

type Item = QuickFoodToSave & { name: string; keep: boolean; error?: string };

// Asked once a meal with quick-added foods is logged: keep them as your own
// foods, or leave them in that meal only. Closing it means "don't save".
export function SaveQuickFoodsDialog({ foods, onDone }: { foods: QuickFoodToSave[]; onDone: () => void }) {
  const router = useRouter();
  const [items, setItems] = React.useState<Item[]>(() => foods.map((item) => ({ ...item, name: item.food.name, keep: true })));
  const [pending, startTransition] = React.useTransition();
  const chosen = items.filter((item) => item.keep);

  function patch(entryId: string, change: Partial<Item>) {
    setItems((current) => current.map((item) => (item.entryId === entryId ? { ...item, ...change } : item)));
  }

  function save() {
    if (pending || chosen.length === 0) return;
    startTransition(async () => {
      const saved = new Set<string>();
      const errors = new Map<string, string>();
      try {
        for (const item of chosen) {
          const result = await saveQuickFood({ entryId: item.entryId, food: { ...item.food, name: item.name } });
          if (result.ok) saved.add(item.entryId);
          else errors.set(item.entryId, Object.values(result.fieldErrors)[0] ?? result.message);
        }
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error(networkFailure("save the food"));
      }
      if (saved.size > 0) {
        toast.success(`${countLabel(saved.size, "food")} added to your foods`);
        router.refresh();
      }
      if (saved.size === chosen.length) {
        onDone();
        return;
      }
      // Whatever didn't save stays listed with its reason.
      setItems((current) =>
        current
          .filter((item) => !saved.has(item.entryId))
          .map((item) => ({ ...item, error: errors.get(item.entryId) })),
      );
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onDone()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <DialogHeader>
            <DialogTitle>Save to your foods?</DialogTitle>
            <DialogDescription>Your meal is logged. Saved foods show up in search next time.</DialogDescription>
          </DialogHeader>
          <ScrollArea viewportClassName="max-h-[50dvh]">
            <ul className="space-y-2 p-1 pr-3">
              {items.map((item) => {
                const id = `save-quick-${item.entryId}`;
                return (
                  <li key={item.entryId} className="flex items-start gap-3 rounded-xl border p-3">
                    <Checkbox
                      className="mt-2.5"
                      aria-label={`Save ${item.name || item.food.name}`}
                      checked={item.keep}
                      disabled={pending}
                      onCheckedChange={(next) => patch(item.entryId, { keep: next === true, error: undefined })}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <Input
                        id={id}
                        aria-label="Food name"
                        value={item.name}
                        maxLength={HEALTH_LIMITS.food.nameMaxLength}
                        disabled={pending || !item.keep}
                        aria-invalid={item.error ? true : undefined}
                        aria-describedby={item.error ? `${id}-error` : `${id}-hint`}
                        onChange={(event) => patch(item.entryId, { name: event.target.value, error: undefined })}
                      />
                      <FieldMessage id={id} error={item.error} hint={kcalPer100(item.food.calories, item.food.baseUnit)} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
              Don&apos;t save
            </Button>
            <Button type="submit" disabled={pending || chosen.length === 0}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
