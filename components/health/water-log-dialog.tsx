"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { GlassWater, Plus } from "lucide-react";
import { toast } from "sonner";

import { updateWater } from "@/app/health-actions";
import { UnitInput } from "@/components/health/unit-input";
import { DialogBackButton } from "@/components/health/dialog-back-button";
import { LogTimeField, logTimeIssue, logTimeToSend, useLogTime } from "@/components/health/log-time-field";
import { useAddWater, WaterPresetButtons } from "@/components/health/water-quick-add";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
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
import { HEALTH_LIMITS } from "@/lib/health/constants";
import { formatIsoDate } from "@/lib/health/dates";
import { waterLogSchema, customWaterAmountSchema, toFieldErrors, updateWaterSchema } from "@/lib/health/validation";
import { formatMl, type WaterEntryRow } from "@/lib/health/water";
import { isRedirectError } from "@/lib/toast-action";
import { HEALTH_FEEDBACK, networkFailure } from "@/lib/health/feedback";

// Add water (date, presets, custom amount) or edit one drink's amount
// (spec 6 HT-WATER-03). The add provider (spec 9) opens it for `?add=water`
// and every "Add water" button.

const WATER = HEALTH_LIMITS.water;

function AmountField({
  id,
  value,
  onChange,
  error,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        Amount
      </label>
      <UnitInput
        id={id}
        unit="ml"
        inputMode="numeric"
        step={WATER.customStepMl}
        min={WATER.entryMl.min}
        max={WATER.entryMl.max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoFocus={autoFocus}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {WATER.entryMl.min}–{WATER.entryMl.max.toLocaleString("en-US")} ml, in steps of {WATER.customStepMl}.
        </p>
      )}
    </div>
  );
}

export function WaterLogDialog({
  today,
  open: openProp,
  onOpenChange,
  onOpenChangeComplete,
  onBack,
  defaultLogDate,
  trigger,
}: {
  today: string;
  // A page's preset date (applied on open); today otherwise.
  defaultLogDate?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  // Shows a back arrow that returns to the dashboard chooser.
  onBack?: () => void;
  // null renders no trigger (the dialog is opened from elsewhere).
  trigger?: React.ReactElement | null;
}) {
  const [innerOpen, setInnerOpen] = React.useState(false);
  const open = openProp ?? innerOpen;
  const controller = useAddWater();

  const [logDate, setLogDate] = React.useState(today);
  const [amount, setAmount] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const logTime = useLogTime();
  const [timeError, setTimeError] = React.useState<string | undefined>();
  const time = logTimeToSend(logTime, logDate, today);
  const timeProblem = timeError ?? logTimeIssue(time, logDate, today);

  // Fresh state on every open (render-time adjustment, not an effect).
  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLogDate(defaultLogDate ?? today);
      setAmount("");
      setError(undefined);
      logTime.reset();
      setTimeError(undefined);
    }
  }

  function setOpen(next: boolean) {
    if (openProp === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  }

  async function addCustom(event: React.FormEvent) {
    event.preventDefault();
    if (timeProblem) return;
    const parsed = waterLogSchema(today).safeParse({ amountMl: amount, logDate, time });
    if (!parsed.success) {
      const errors = toFieldErrors(parsed.error);
      setError(errors.amountMl ?? errors.logDate);
      setTimeError(errors.time);
      return;
    }
    const stepped = customWaterAmountSchema.safeParse(amount);
    if (!stepped.success) {
      setError(stepped.error.issues[0]?.message);
      return;
    }
    const result = await controller.add(parsed.data.amountMl as number, logDate, time);
    if (!result) return;
    if (!result.ok) {
      if (result.fieldErrors.time) setTimeError(result.fieldErrors.time);
      else setError(result.fieldErrors.amountMl ?? result.fieldErrors.logDate ?? result.message);
    } else setOpen(false);
  }

  const backfill = logDate !== today;

  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={onOpenChangeComplete}>
      {trigger === null ? null : (
        <DialogTrigger
          render={
            trigger ?? (
              <Button size="sm">
                <Plus />
                Add water
              </Button>
            )
          }
        />
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {onBack ? <DialogBackButton onClick={onBack} /> : null}
            <GlassWater className="size-4 text-sky-600 dark:text-sky-400" />
            Add water
          </DialogTitle>
          <DialogDescription>
            {backfill ? `Logging for ${formatIsoDate(logDate, { withYear: true })}.` : "Tap an amount, or enter your own."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-[1fr_8rem] items-start gap-3">
          <div className="space-y-1.5">
            <label htmlFor="water-date" className="text-sm font-medium">
              Date
            </label>
            <DatePicker
              id="water-date"
              name="logDate"
              value={logDate}
              onValueChange={(value) => {
                setLogDate(value || today);
                setTimeError(undefined);
              }}
              max={today}
            />
          </div>
          <LogTimeField
            id="water-time"
            isToday={logDate === today}
            value={logTime.time}
            onChange={(value) => {
              logTime.setTime(value);
              setTimeError(undefined);
            }}
            error={timeProblem}
          />
        </div>

        <WaterPresetButtons
          size="compact"
          logDate={logDate}
          time={time}
          controller={controller}
          onAdded={() => setOpen(false)}
          disabled={Boolean(timeProblem)}
        />

        <form onSubmit={addCustom} className="space-y-4 border-t pt-4" noValidate>
          <AmountField
            id="water-amount"
            value={amount}
            onChange={(value) => {
              setAmount(value);
              setError(undefined);
            }}
            error={error}
          />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={controller.pending || amount.trim() === ""}>
              {controller.pending ? "Adding..." : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Changes one drink's amount. Its date and time stay as they were.
export function WaterEditDialog({
  entry,
  open,
  onOpenChange,
}: {
  entry: WaterEntryRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [amount, setAmount] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, startTransition] = React.useTransition();

  const [shownId, setShownId] = React.useState<string | null>(null);
  const currentId = open ? (entry?.id ?? null) : null;
  if (currentId !== shownId) {
    setShownId(currentId);
    if (entry && currentId) {
      setAmount(String(entry.amountMl));
      setError(undefined);
    }
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!entry) return;
    const parsed = updateWaterSchema.safeParse({ id: entry.id, amountMl: amount });
    if (!parsed.success) {
      setError(toFieldErrors(parsed.error).amountMl);
      return;
    }
    const stepped = customWaterAmountSchema.safeParse(amount);
    if (!stepped.success && parsed.data.amountMl !== entry.amountMl) {
      setError(stepped.error.issues[0]?.message);
      return;
    }
    if (parsed.data.amountMl === entry.amountMl) {
      onOpenChange(false);
      return;
    }
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set("id", entry.id);
        formData.set("amountMl", String(parsed.data.amountMl));
        const result = await updateWater(formData);
        if (!result.ok) {
          setError(result.fieldErrors.amountMl ?? result.message);
          return;
        }
        if (result.data.warning) {
          toast.warning(HEALTH_FEEDBACK.waterUpdated, {
            description: `${formatMl(result.data.amountMl)}. That day is now at ${formatMl(result.data.dayTotalMl)}; double-check the amounts.`,
          });
        } else {
          toast.success(HEALTH_FEEDBACK.waterUpdated, { description: formatMl(result.data.amountMl) });
        }
        onOpenChange(false);
        router.refresh();
      } catch (caught) {
        if (isRedirectError(caught)) throw caught;
        toast.error(networkFailure("update the entry"));
      }
    });
  }

  return (
    <Dialog open={open && entry !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit water</DialogTitle>
          <DialogDescription>
            {entry ? `Logged ${formatIsoDate(entry.logDate, { withYear: true })}. Only the amount changes.` : null}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4" noValidate>
          <AmountField
            id="water-edit-amount"
            value={amount}
            onChange={(value) => {
              setAmount(value);
              setError(undefined);
            }}
            error={error}
            autoFocus
          />
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
