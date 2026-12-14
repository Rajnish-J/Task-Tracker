"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CopyPlus } from "lucide-react";
import { toast } from "sonner";

import { repeatMeals } from "@/app/health-actions";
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
import { addDaysIso, formatIsoDate } from "@/lib/health/dates";
import { isRedirectError } from "@/lib/toast-action";

// "Repeat yesterday" (spec 9 HT-ADD-04): copies every meal of the day before
// `toDate` onto `toDate`, through the same server validation as any meal. A
// day that already has meals is only added to after the user confirms;
// nothing is overwritten.
export function RepeatMealsButton({
  today,
  toDate = today,
  onRepeated,
  variant = "outline",
  size = "sm",
}: {
  today: string;
  toDate?: string;
  onRepeated?: () => void;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [existingMeals, setExistingMeals] = React.useState<number | null>(null);
  const fromDate = addDaysIso(toDate, -1);
  const fromLabel = toDate === today ? "yesterday" : formatIsoDate(fromDate);
  const toLabel = toDate === today ? "today" : formatIsoDate(toDate);

  function run(confirm: boolean) {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await repeatMeals({ fromDate, toDate, confirm });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        if (result.data.status === "needs_confirm") {
          setExistingMeals(result.data.existingMeals);
          return;
        }
        setExistingMeals(null);
        const { mealCount, entryCount } = result.data;
        toast.success(`Repeated ${mealCount} meal${mealCount === 1 ? "" : "s"} from ${fromLabel}`, {
          description: `${entryCount} food${entryCount === 1 ? "" : "s"} added to ${toLabel}.`,
        });
        onRepeated?.();
        router.refresh();
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("Couldn't repeat the meals. Please try again.", {
          action: { label: "Retry", onClick: () => run(confirm) },
        });
      }
    });
  }

  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={pending} onClick={() => run(false)}>
        <CopyPlus />
        {pending ? "Repeating..." : toDate === today ? "Repeat yesterday" : "Repeat the day before"}
      </Button>
      <Dialog open={existingMeals !== null} onOpenChange={(next) => !next && setExistingMeals(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Add {fromLabel}&apos;s meals too?</DialogTitle>
            <DialogDescription>
              {toLabel === "today" ? "Today" : toLabel} already has {existingMeals} meal
              {existingMeals === 1 ? "" : "s"}. They stay as they are; {fromLabel}&apos;s meals are added next to them.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="button" disabled={pending} onClick={() => run(true)}>
              {pending ? "Adding..." : "Add them"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
