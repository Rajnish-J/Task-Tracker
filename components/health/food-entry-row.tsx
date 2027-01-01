"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deleteFoodEntry, restoreFoodEntry } from "@/app/health-actions";
import type { EditableEntry } from "@/components/health/food-entry-edit-dialog";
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
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { formatNutrientValue } from "@/lib/health/food-format";
import type { NutrientKey } from "@/lib/health/nutrients";
import { isRedirectError } from "@/lib/toast-action";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { cn } from "@/lib/utils";

// "2 roti · 80 g", "150 g", "250 ml".
export function entryQuantityLabel(entry: EditableEntry): string {
  const base = entry.food?.baseUnit ?? (entry.unit === "ml" ? "ml" : "g");
  const amount = formatNutrientValue("proteinG", entry.quantity);
  if (entry.unit !== "piece") return `${amount} ${entry.unit}`;
  const label = entry.food?.servingLabel?.replace(/^1\s+/, "") || (entry.quantity === 1 ? "piece" : "pieces");
  return `${amount} ${label} · ${formatNutrientValue("proteinG", entry.quantityInBase)} ${base}`;
}

// One logged food: name, amount, the page's nutrient, and edit/delete actions
// (spec 5 HT-NUTRI-06). Deleting asks first, then offers a 5-second undo that
// puts back the exact snapshot.
export function FoodEntryRow({
  entry,
  nutrient,
  unit,
  onEdit,
}: {
  entry: EditableEntry;
  // The value shown on the right (the page's metric).
  nutrient: NutrientKey;
  unit: string;
  onEdit: (entry: EditableEntry) => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const [hidden, setHidden] = React.useState(false);

  function remove() {
    startTransition(async () => {
      try {
        const result = await deleteFoodEntry(entry.id);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setConfirming(false);
        setHidden(true);
        const { undoToken, foodName } = result.data;
        toast.success(HEALTH_FEEDBACK.entryDeleted, {
          description: foodName,
          duration: HEALTH_LIMITS.nutrition.undoSeconds * 1000,
          action: {
            label: "Undo",
            onClick: async () => {
              try {
                const restored = await restoreFoodEntry(undoToken);
                if (!restored.ok) {
                  toast.error(restored.message);
                  return;
                }
                setHidden(false);
                toast.success(HEALTH_FEEDBACK.entryRestored, { description: foodName });
                router.refresh();
              } catch (error) {
                if (isRedirectError(error)) throw error;
                toast.error("Couldn't restore the entry.");
              }
            },
          },
        });
        router.refresh();
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error(networkFailure("delete the entry"), { action: { label: "Retry", onClick: remove } });
      }
    });
  }

  if (hidden) return null;

  return (
    <li className={cn("flex items-center gap-3 py-2.5", pending && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {entry.foodName}
          {entry.brand ? <span className="font-normal text-muted-foreground"> · {entry.brand}</span> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {entryQuantityLabel(entry)}
          {entry.foodItemId === null ? (
            <span className="ml-1.5 italic" title="This food isn't in your foods or the catalog. Its logged nutrition is kept.">
              · not in your foods
            </span>
          ) : null}
        </p>
      </div>
      <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
        {formatNutrientValue(nutrient, entry[nutrient])}
        <span className="ml-0.5 text-xs font-normal text-muted-foreground">{unit}</span>
      </p>
      <div className="flex shrink-0 items-center">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${entry.foodName}`}
          onClick={() => onEdit(entry)}
        >
          <Pencil />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${entry.foodName}`}
          onClick={() => setConfirming(true)}
          disabled={pending}
        >
          <Trash2 />
        </Button>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {entry.foodName}?</DialogTitle>
            <DialogDescription>
              It will be removed from this meal and your totals. If it&apos;s the meal&apos;s only food, the meal goes too. You
              can undo for a few seconds.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
              {pending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
