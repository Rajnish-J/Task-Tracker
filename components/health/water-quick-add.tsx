"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GlassWater, Plus } from "lucide-react";
import { toast } from "sonner";

import { addWater, deleteWater, type HealthActionResult, type SaveWaterData } from "@/app/health-actions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HEALTH_LIMITS, WATER_PRESETS_ML } from "@/lib/health/constants";
import { formatMl } from "@/lib/health/water";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// One-tap water logging (spec 6 HT-WATER-02): the presets as compact buttons
// in the dashboard card's popover or as large buttons on the water page. Every
// add goes through useAddWater, so the toasts, the in-flight guard and the
// refresh behave the same everywhere.

const WATER = HEALTH_LIMITS.water;

export type AddWaterResult = HealthActionResult<SaveWaterData> | undefined;

// Undoes an add: deletes the row it created.
async function undoAdd(id: string, refresh: () => void) {
  try {
    const result = await deleteWater(id);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(HEALTH_FEEDBACK.entryDeleted);
    refresh();
  } catch (error) {
    if (isRedirectError(error)) throw error;
    toast.error("Couldn't undo. Delete the entry from the log instead.");
  }
}

// Adds one drink. A second call while one is in flight, or within a second of
// the last submit, is ignored: the ref catches a double click before React
// re-renders the disabled buttons. The server also folds an identical add
// within 1.5 s into the first (HT-WATER-04).
export function useAddWater() {
  const router = useRouter();
  const inFlight = React.useRef(false);
  const [pending, setPending] = React.useState(false);

  const add = React.useCallback(
    async function addOnce(amountMl: number, logDate?: string, time?: string): Promise<AddWaterResult> {
      if (inFlight.current) return undefined;
      inFlight.current = true;
      setPending(true);
      const startedAt = Date.now();
      try {
        const formData = new FormData();
        formData.set("amountMl", String(amountMl));
        if (logDate) formData.set("logDate", logDate);
        if (time) formData.set("time", time);
        const result = await addWater(formData);
        if (!result.ok) {
          toast.error(result.message);
          return result;
        }
        // The first request already showed its toast.
        if (result.data.duplicate) return result;

        const { id, dayTotalMl, warning } = result.data;
        const options = {
          duration: WATER.undoSeconds * 1000,
          action: { label: "Undo", onClick: () => void undoAdd(id, () => router.refresh()) },
        };
        if (warning) {
          toast.warning(HEALTH_FEEDBACK.waterAdded(amountMl), {
            ...options,
            description: `That day is now at ${formatMl(dayTotalMl)}, more than ${formatMl(WATER.dailyWarnMl)}. Double-check the amounts.`,
          });
        } else {
          toast.success(HEALTH_FEEDBACK.waterAdded(amountMl), {
            ...options,
            description: `${formatMl(dayTotalMl)} logged that day.`,
          });
        }
        router.refresh();
        return result;
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error(networkFailure("log the water"), {
          action: { label: "Retry", onClick: () => void addOnce(amountMl, logDate, time) },
        });
        return undefined;
      } finally {
        const release = () => {
          inFlight.current = false;
          setPending(false);
        };
        const wait = WATER.submitCooldownMs - (Date.now() - startedAt);
        if (wait > 0) setTimeout(release, wait);
        else release();
      }
    },
    [router],
  );

  return { add, pending };
}

export type AddWaterController = ReturnType<typeof useAddWater>;

export function WaterPresetButtons({
  size = "large",
  logDate,
  time,
  disabled = false,
  onAdded,
  controller,
  className,
}: {
  size?: "compact" | "large";
  // Defaults to today on the server.
  logDate?: string;
  // "HH:mm" when the drink was had; omitted means now.
  time?: string;
  // Disables the presets (e.g. while the dialog's time is invalid).
  disabled?: boolean;
  onAdded?: (result: SaveWaterData) => void;
  // Share one in-flight guard with other add controls (the add dialog).
  controller?: AddWaterController;
  className?: string;
}) {
  const own = useAddWater();
  const { add, pending } = controller ?? own;

  async function handle(amountMl: number) {
    const result = await add(amountMl, logDate, time);
    if (result?.ok) onAdded?.(result.data);
  }

  return (
    <div
      role="group"
      aria-label="Add water"
      className={cn(size === "large" ? "grid grid-cols-2 gap-3 sm:grid-cols-4" : "grid grid-cols-2 gap-2", className)}
    >
      {WATER_PRESETS_ML.map((amountMl) => (
        <Button
          key={amountMl}
          type="button"
          variant="outline"
          disabled={pending || disabled}
          onClick={() => void handle(amountMl)}
          aria-label={`Add ${formatMl(amountMl)} of water`}
          className={cn(
            "tabular-nums",
            size === "large" ? "h-16 flex-col gap-1 text-base font-semibold" : "h-10 justify-start",
          )}
        >
          <GlassWater className={cn("text-sky-600 dark:text-sky-400", size === "large" && "size-5")} />
          {formatMl(amountMl, { litres: true })}
        </Button>
      ))}
    </div>
  );
}

// The dashboard card's "+" button: a popover with the presets. It sits next
// to the card's link, never inside it, so the two never trigger each other.
export function WaterQuickAddPopover({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Quick add water"
            className={cn("bg-background/80", className)}
          />
        }
      >
        <Plus />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-3">
        <p className="mb-2 text-sm font-medium">Add water</p>
        <WaterPresetButtons size="compact" onAdded={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
