"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GlassWater, Plus } from "lucide-react";
import { toast } from "sonner";

import { addWater, type HealthActionResult, type SaveWaterData } from "@/app/health-actions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HEALTH_LIMITS, WATER_PRESETS_ML } from "@/lib/health/constants";
import { formatMl } from "@/lib/health/water";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// One-tap water logging (spec 6 HT-WATER-02): the presets as compact buttons
// in the dashboard card's popover or as large buttons on the water page. Every
// add goes through useAddWater, so the toasts, the in-flight guard and the
// refresh behave the same everywhere.

const WATER = HEALTH_LIMITS.water;

export type AddWaterResult = HealthActionResult<SaveWaterData> | undefined;

// Adds one drink. A second call while one is in flight is ignored (the ref
// catches a double click before React re-renders the disabled buttons).
export function useAddWater() {
  const router = useRouter();
  const inFlight = React.useRef(false);
  const [pending, setPending] = React.useState(false);

  const add = React.useCallback(
    async (amountMl: number, logDate?: string): Promise<AddWaterResult> => {
      if (inFlight.current) return undefined;
      inFlight.current = true;
      setPending(true);
      try {
        const formData = new FormData();
        formData.set("amountMl", String(amountMl));
        if (logDate) formData.set("logDate", logDate);
        const result = await addWater(formData);
        if (!result.ok) {
          toast.error(result.message);
          return result;
        }
        const { dayTotalMl, warning } = result.data;
        if (warning) {
          toast.warning(`+${formatMl(amountMl)}`, {
            description: `That day is now at ${formatMl(dayTotalMl)}, more than ${formatMl(WATER.dailyWarnMl)}. Double-check the amounts.`,
          });
        } else {
          toast.success(`+${formatMl(amountMl)}`, { description: `${formatMl(dayTotalMl)} logged that day.` });
        }
        router.refresh();
        return result;
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("Couldn't log the water. Please try again.");
        return undefined;
      } finally {
        inFlight.current = false;
        setPending(false);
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
  onAdded,
  controller,
  className,
}: {
  size?: "compact" | "large";
  // Defaults to today on the server.
  logDate?: string;
  onAdded?: (result: SaveWaterData) => void;
  // Share one in-flight guard with other add controls (the add dialog).
  controller?: AddWaterController;
  className?: string;
}) {
  const own = useAddWater();
  const { add, pending } = controller ?? own;

  async function handle(amountMl: number) {
    const result = await add(amountMl, logDate);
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
          disabled={pending}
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
