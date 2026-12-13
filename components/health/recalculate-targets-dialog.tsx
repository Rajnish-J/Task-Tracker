"use client";

import * as React from "react";
import { ArrowRight, RefreshCw, Scale } from "lucide-react";
import { toast } from "sonner";

import { applyRecalculatedTargets } from "@/app/health-actions";
import { TARGET_FIELD_META } from "@/components/health/target-fields";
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
import { HEALTH_TARGET_KEYS, type HealthTargets } from "@/lib/health/calculations";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

export type RecalculationPreview = HealthTargets & {
  weightKg: number;
  estimated: boolean;
  clampedToFloor: boolean;
  exceedsDisplayCap: boolean;
};

// Current vs recalculated targets side by side. Nothing changes until the user
// confirms; manual overrides are replaced only then.
export function RecalculateTargetsDialog({
  current,
  preview,
  trigger,
}: {
  current: Partial<Record<keyof HealthTargets, number | null>>;
  // null when the profile can't be calculated (e.g. no weight yet).
  preview: RecalculationPreview | null;
  trigger?: React.ReactElement;
}) {
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const changed = preview ? HEALTH_TARGET_KEYS.filter((key) => current[key] !== preview[key]) : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger ?? (
            <Button type="button" variant="outline" size="sm" disabled={!preview}>
              <RefreshCw />
              Recalculate
            </Button>
          )
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Recalculate targets?</DialogTitle>
          <DialogDescription>
            {preview
              ? `Based on your current profile and ${preview.weightKg.toFixed(1)} kg${preview.estimated ? " (estimated from your target weight)" : ""}. Applying replaces any targets you set by hand.`
              : "Add a weigh-in and complete your profile to calculate targets."}
          </DialogDescription>
        </DialogHeader>

        {preview ? (
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Target</th>
                  <th className="px-3 py-2 text-right font-medium">Current</th>
                  <th className="w-6" aria-hidden />
                  <th className="px-3 py-2 text-right font-medium">New</th>
                </tr>
              </thead>
              <tbody>
                {HEALTH_TARGET_KEYS.map((key) => {
                  const meta = TARGET_FIELD_META[key];
                  const before = current[key];
                  const after = preview[key];
                  const differs = before !== after;
                  return (
                    <tr key={key} className="border-t">
                      <td className="px-3 py-1.5">{meta.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">
                        {before === null || before === undefined ? "—" : `${before.toLocaleString("en-US")} ${meta.unit}`}
                      </td>
                      <td aria-hidden className="text-muted-foreground">
                        {differs ? <ArrowRight className="size-3" /> : null}
                      </td>
                      <td className={cn("px-3 py-1.5 text-right tabular-nums", differs && "font-semibold")}>
                        {after.toLocaleString("en-US")} {meta.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {preview?.clampedToFloor ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Calories are held at the safe minimum for your profile.
          </p>
        ) : null}
        {preview?.exceedsDisplayCap ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            This calorie target is unusually high. Check your weight and activity level.
          </p>
        ) : null}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Keep current</DialogClose>
          <Button
            type="button"
            disabled={!preview || pending || changed.length === 0}
            onClick={() =>
              startTransition(async () => {
                try {
                  const result = await applyRecalculatedTargets();
                  if (result.ok) {
                    toast.success("Targets updated");
                    setOpen(false);
                  } else {
                    toast.error(result.message);
                  }
                } catch (error) {
                  if (isRedirectError(error)) throw error;
                  toast.error("Couldn't update targets. Please try again.");
                }
              })
            }
          >
            {pending ? "Applying..." : changed.length === 0 ? "Already up to date" : `Apply ${changed.length} change${changed.length === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// "Your weight changed — recalculate?" banner for the weight and settings pages.
export function RecalculateHint({
  currentWeightKg,
  targetsWeightKg,
  current,
  preview,
}: {
  currentWeightKg: number;
  targetsWeightKg: number;
  current: Partial<Record<keyof HealthTargets, number | null>>;
  preview: RecalculationPreview | null;
}) {
  const diff = Math.round((currentWeightKg - targetsWeightKg) * 10) / 10;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm">
      <Scale className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
      <p className="min-w-0 flex-1">
        Your weight is {Math.abs(diff).toFixed(1)} kg {diff < 0 ? "lower" : "higher"} than when your targets were
        set. Recalculate targets?
      </p>
      <RecalculateTargetsDialog
        current={current}
        preview={preview}
        trigger={
          <Button type="button" size="sm" variant="outline" disabled={!preview}>
            <RefreshCw />
            Review
          </Button>
        }
      />
    </div>
  );
}
