"use client";

import * as React from "react";
import { toast } from "sonner";

import { clearBudget, setBudget } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import type { BudgetEdit } from "@/lib/finance/budgets";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { minorToInput } from "@/lib/finance/transaction-form";
import { cn } from "@/lib/utils";

export type BudgetDialogTarget = {
  categoryId: string;
  name: string;
  icon: string | null;
  // What is stored now; null when the category has no budget in that scope.
  defaultMinor: number | null;
  overrideMinor: number | null;
  // Pre-fills the amount for a category with no budget yet.
  suggestionMinor: number | null;
};

type Scope = "default" | "month";

// Set, change or clear one category's budget (spec 8 FT-BUDGET-02). A dialog on
// md+ and a bottom sheet on phones, mounted while wanted and closed through
// onOpenChange(false). `onOptimistic` runs inside the save transition so the
// meters move before the server answers (and snap back if it refuses).
export function BudgetDialog({
  target,
  month,
  onOptimistic,
  onOpenChange,
}: {
  target: BudgetDialogTarget;
  month: MonthKey;
  onOptimistic: (edit: BudgetEdit) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const [open, setOpen] = React.useState(true);
  const [scope, setScope] = React.useState<Scope>(target.overrideMinor !== null ? "month" : "default");
  const [amount, setAmount] = React.useState(() => {
    const current = target.overrideMinor ?? target.defaultMinor ?? target.suggestionMinor;
    return current === null ? "" : minorToInput(current);
  });
  const [error, setError] = React.useState<string | undefined>();
  const [pending, startTransition] = React.useTransition();
  const ids = React.useId();
  const stored = scope === "month" ? target.overrideMinor : target.defaultMinor;
  const monthName = formatMonth(month);

  function close(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function chooseScope(next: Scope) {
    setScope(next);
    setError(undefined);
    const known = next === "month" ? target.overrideMinor : target.defaultMinor;
    // Switching scope shows what that scope holds; otherwise keep what was typed.
    if (known !== null) setAmount(minorToInput(known));
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      // Move the meter now for a sensible amount; the server still validates,
      // and the edit is dropped if it refuses.
      const minor = parseMoneyInput(amount);
      if (minor !== null && minor > 0) onOptimistic({ categoryId: target.categoryId, scope, amountMinor: minor });
      const result = await setBudget({ categoryId: target.categoryId, amount, scope, month });
      if (!result.ok) {
        setError(result.fieldErrors.amount ?? result.fieldErrors.categoryId ?? result.message);
        return;
      }
      toast.success(scope === "month" ? `${target.name} budget set for ${monthName}` : `${target.name} budget saved`);
      close(false);
    });
  }

  function clear() {
    startTransition(async () => {
      const result = await clearBudget({ categoryId: target.categoryId, scope, month });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success(
        scope === "month" ? `${monthName} override cleared for ${target.name}` : `${target.name} budget cleared`,
      );
      close(false);
    });
  }

  const amountId = `${ids}-amount`;
  const title = `${target.icon ? `${target.icon} ` : ""}${target.name} budget`;
  const description = "A monthly limit for this category, subcategories included.";

  const body = (
    <form onSubmit={save} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={amountId} className="text-sm font-medium">
          Amount
        </label>
        <Input
          id={amountId}
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          placeholder="₹8,000"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            setError(undefined);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${amountId}-error` : undefined}
        />
        {error ? (
          <p id={`${amountId}-error`} className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {target.suggestionMinor !== null && target.defaultMinor === null && target.overrideMinor === null ? (
          <p className="text-xs text-muted-foreground">
            Pre-filled with your average of the last 6 months ({formatMoney(target.suggestionMinor)}).
          </p>
        ) : null}
      </div>

      <div role="group" aria-label="Applies to" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(
          [
            ["default", "Every month"],
            ["month", `${monthName} only`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={scope === value}
            onClick={() => chooseScope(value)}
            className={cn(
              "cursor-pointer rounded-md px-2 py-1.5 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              scope === value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">
        {scope === "default"
          ? "The default applies to every month unless one has its own amount."
          : target.defaultMinor !== null
            ? `Only ${monthName} changes. Other months keep the default of ${formatMoney(target.defaultMinor)}.`
            : `Only ${monthName} gets this limit.`}
      </p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {stored !== null ? (
          <Button type="button" variant="ghost" className="text-destructive sm:mr-auto" disabled={pending} onClick={clear}>
            {scope === "month" ? "Remove override" : "Clear budget"}
          </Button>
        ) : null}
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={close}>
        <SheetContent side="bottom" className="max-h-[92svh] gap-0 rounded-t-2xl p-0">
          <SheetHeader className="pb-3">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-[calc(var(--dock-clearance,0px)+1rem)]">{body}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
