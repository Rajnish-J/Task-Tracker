"use client";

import * as React from "react";
import { Scale } from "lucide-react";
import { toast } from "sonner";

import { previewReconcile, reconcileAccount } from "@/app/finance-actions";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import { reconcileDifference } from "@/lib/finance/reconcile";
import { cn } from "@/lib/utils";

type Preview = { status: "loading" } | { status: "ready"; computedMinor: number } | { status: "error"; message: string };

// "Reconcile balance" (spec 3 FT-LEDGER-04): enter what the account really
// holds on a date; the dialog shows the computed balance, the entered one and
// the difference, and on confirm posts that difference as one adjustment.
// Adjustments change the balance only, never income or spent.
//
// `trigger: null` renders no trigger: the caller mounts the dialog with
// `defaultOpen` when it should show (e.g. from a dropdown item, which can't
// host a trigger because the menu unmounts on select) and unmounts it from
// `onOpenChange(false)`.
export function ReconcileBalanceDialog({
  accountId,
  accountName,
  today,
  trigger,
  defaultOpen = false,
  onOpenChange,
}: {
  accountId: string;
  accountName: string;
  today: string;
  trigger?: React.ReactElement | null;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [onDate, setOnDate] = React.useState(today);
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [preview, setPreview] = React.useState<Preview>({ status: "loading" });
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [submitting, startSubmit] = React.useTransition();
  // Ignores a preview answer that arrives after a newer date was picked.
  const request = React.useRef(0);
  const ids = React.useId();

  // Asks for the computed balance on `date`; callers set "loading" first.
  const fetchPreview = React.useCallback(
    (date: string) => {
      const current = ++request.current;
      void previewReconcile({ accountId, onDate: date }).then(
        (result) => {
          if (current !== request.current) return;
          setPreview(
            result.ok
              ? { status: "ready", computedMinor: result.data.computedMinor }
              : { status: "error", message: result.fieldErrors.onDate ?? result.message },
          );
        },
        () => {
          if (current === request.current) setPreview({ status: "error", message: "Couldn't load the balance." });
        },
      );
    },
    [accountId],
  );

  function loadPreview(date: string) {
    setPreview({ status: "loading" });
    fetchPreview(date);
  }

  // Opened on mount: the state already starts empty and "loading".
  const openedOnMount = React.useRef(defaultOpen);
  React.useEffect(() => {
    if (!openedOnMount.current) return;
    openedOnMount.current = false;
    fetchPreview(today);
  }, [fetchPreview, today]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
    if (next) {
      setOnDate(today);
      setAmount("");
      setNote("");
      setFieldErrors({});
      loadPreview(today);
    }
  }

  function handleDateChange(value: string) {
    setOnDate(value);
    setFieldErrors((errors) => withoutField(errors, "onDate"));
    if (value) loadPreview(value);
  }

  const actualMinor = amount.trim() === "" ? null : parseMoneyInput(amount, { allowNegative: true });
  const difference =
    preview.status === "ready" && actualMinor !== null ? reconcileDifference(preview.computedMinor, actualMinor) : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (actualMinor === null) {
      setFieldErrors({ actualBalanceMinor: "Enter the balance as an amount, like 50,000 or 250.50." });
      return;
    }
    startSubmit(async () => {
      const result = await reconcileAccount({
        accountId,
        onDate,
        actualBalanceMinor: actualMinor,
        note: note.trim() || undefined,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
        return;
      }
      const { differenceMinor, transactionId } = result.data;
      toast.success(
        transactionId ? `${accountName} reconciled` : `${accountName} already matches`,
        {
          description: transactionId
            ? `Posted a ${formatMoney(differenceMinor, { sign: true })} balance adjustment.`
            : "Nothing was posted.",
        },
      );
      handleOpenChange(false);
    });
  }

  const amountId = `${ids}-amount`;
  const dateId = `${ids}-date`;
  const noteId = `${ids}-note`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger === null ? null : (
        <DialogTrigger
          render={
            trigger ?? (
              <Button size="sm" variant="outline">
                <Scale />
                Reconcile balance
              </Button>
            )
          }
        />
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Scale className="size-4 text-muted-foreground" />
            Reconcile {accountName}
          </DialogTitle>
          <DialogDescription>
            Enter what the account actually held at the end of a day. The difference is posted as a balance
            adjustment, which isn&apos;t counted as income or spent.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={dateId}>
                Date
              </label>
              <DatePicker
                id={dateId}
                name="onDate"
                value={onDate}
                onValueChange={handleDateChange}
                max={today}
                aria-invalid={Boolean(fieldErrors.onDate)}
                aria-describedby={fieldErrors.onDate ? `${dateId}-error` : undefined}
              />
              <FieldError id={`${dateId}-error`} message={fieldErrors.onDate} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={amountId}>
                Actual balance
              </label>
              <Input
                id={amountId}
                inputMode="decimal"
                autoComplete="off"
                placeholder="₹0"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setFieldErrors((errors) => withoutField(errors, "actualBalanceMinor"));
                }}
                aria-invalid={Boolean(fieldErrors.actualBalanceMinor)}
                aria-describedby={fieldErrors.actualBalanceMinor ? `${amountId}-error` : undefined}
                autoFocus
              />
              <FieldError id={`${amountId}-error`} message={fieldErrors.actualBalanceMinor} />
            </div>
          </div>

          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm" aria-live="polite">
            <dt className="text-muted-foreground">Computed balance</dt>
            <dd className="text-right tabular-nums">
              {preview.status === "ready"
                ? formatMoney(preview.computedMinor)
                : preview.status === "loading"
                  ? "…"
                  : "—"}
            </dd>
            <dt className="text-muted-foreground">You entered</dt>
            <dd className="text-right tabular-nums">{actualMinor === null ? "—" : formatMoney(actualMinor)}</dd>
            <dt className="font-medium">Adjustment</dt>
            <dd
              className={cn(
                "text-right font-medium tabular-nums",
                difference !== null && difference < 0 && "text-destructive",
              )}
            >
              {difference === null ? "—" : difference === 0 ? "None" : formatMoney(difference, { sign: true })}
            </dd>
          </dl>
          {preview.status === "error" ? <p className="text-sm text-destructive">{preview.message}</p> : null}
          {difference === 0 ? (
            <p className="text-sm text-muted-foreground">The balance already matches. Nothing will be posted.</p>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor={noteId}>
              Note <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id={noteId}
              rows={2}
              maxLength={FINANCE_LIMITS.maxDescription}
              placeholder="Unrecorded cash, bank charges…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <FieldError id={`${noteId}-error`} message={fieldErrors.note} />
          </div>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={submitting || preview.status !== "ready" || actualMinor === null}>
              {submitting ? "Reconciling…" : difference === 0 ? "Confirm" : "Post adjustment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function withoutField(errors: Record<string, string>, field: string): Record<string, string> {
  if (!(field in errors)) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}
