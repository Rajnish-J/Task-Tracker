"use client";

import * as React from "react";
import { ArrowRight, CopyPlus, ListChecks, PinIcon } from "lucide-react";
import { toast } from "sonner";

import { copyBudgetsFromLastMonth, previewCopyBudgets, promoteBudgetsToDefaults } from "@/app/finance-actions";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import type { CopyItem, CopyPlan } from "@/lib/finance/budgets";
import { previousMonthOf } from "@/lib/finance/budgets";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";

function ItemName({ item }: { item: CopyItem }) {
  return (
    <span className="min-w-0 truncate">
      {item.icon ? <span aria-hidden className="mr-1.5">{item.icon}</span> : null}
      {item.name}
    </span>
  );
}

// "Copy from last month" (spec 8 FT-BUDGET-04): previews what would be written
// as this month's overrides, and asks again before replacing amounts that were
// set for this month already. A past month is labelled as back-filling.
function CopyDialog({
  month,
  isCurrentMonth,
  onOpenChange,
}: {
  month: MonthKey;
  isCurrentMonth: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const [plan, setPlan] = React.useState<CopyPlan | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const from = formatMonth(previousMonthOf(month));
  const to = formatMonth(month);

  React.useEffect(() => {
    let cancelled = false;
    void previewCopyBudgets({ month }).then((result) => {
      if (cancelled) return;
      if (result.ok) setPlan(result.data);
      else setFailure(result.message);
    });
    return () => {
      cancelled = true;
    };
  }, [month]);

  function close(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  const overwrite = (plan?.toOverwrite.length ?? 0) > 0;
  const nothing = plan !== null && plan.toCreate.length === 0 && plan.toOverwrite.length === 0;

  function copy() {
    startTransition(async () => {
      const result = await copyBudgetsFromLastMonth({ month, overwrite });
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      toast.success(`Copied ${result.data.created + result.data.overwritten} budgets from ${from}`);
      close(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copy from {from}</DialogTitle>
          <DialogDescription>
            {isCurrentMonth
              ? `Sets ${to} to the amounts ${from} had. Other months aren't touched.`
              : `Back-filling ${to}: sets it to the amounts ${from} had. Other months aren't touched.`}
          </DialogDescription>
        </DialogHeader>
        {failure ? <p role="alert" className="text-sm text-destructive">{failure}</p> : null}
        {plan === null && !failure ? <p className="text-sm text-muted-foreground">Checking {from}…</p> : null}
        {nothing ? <p className="text-sm text-muted-foreground">Nothing to copy: {from} has no budgets that differ from {to}.</p> : null}
        {plan && !nothing ? (
          <ScrollArea className="-mx-1" viewportClassName="max-h-[50svh]">
            <div className="flex flex-col gap-4 px-1 text-sm">
              {plan.toCreate.length > 0 ? (
                <section aria-label="New for this month">
                  <h3 className="mb-1 font-medium">New for {to}</h3>
                  <ul className="flex flex-col gap-1">
                    {plan.toCreate.map((item) => (
                      <li key={item.categoryId} className="flex items-center justify-between gap-3">
                        <ItemName item={item} />
                        <span className="tabular-nums">{formatMoney(item.amountMinor)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {plan.toOverwrite.length > 0 ? (
                <section aria-label="Replaces amounts set for this month">
                  <h3 className="mb-1 font-medium text-amber-700 dark:text-amber-400">Replaces what you set for {to}</h3>
                  <ul className="flex flex-col gap-1">
                    {plan.toOverwrite.map((item) => (
                      <li key={item.categoryId} className="flex items-center justify-between gap-3">
                        <ItemName item={item} />
                        <span className="flex items-center gap-1.5 tabular-nums">
                          <span className="text-muted-foreground line-through">{formatMoney(item.fromMinor)}</span>
                          <ArrowRight className="size-3" aria-hidden />
                          {formatMoney(item.amountMinor)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </ScrollArea>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" disabled={pending || plan === null || nothing} onClick={copy}>
            {pending ? "Copying…" : overwrite ? "Overwrite and copy" : "Copy"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PromoteDialog({
  month,
  overrides,
  onOpenChange,
}: {
  month: MonthKey;
  overrides: number;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const name = formatMonth(month);

  function close(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function promote() {
    startTransition(async () => {
      const result = await promoteBudgetsToDefaults({ month });
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      toast.success(`${result.data.promoted} ${result.data.promoted === 1 ? "budget is" : "budgets are"} now the default`);
      close(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Make {name} the default?</DialogTitle>
          <DialogDescription>
            {overrides === 1 ? "The 1 amount" : `The ${overrides} amounts`} set for {name} only will become the default for every month, replacing the current
            default. Months with their own amount keep it.
          </DialogDescription>
        </DialogHeader>
        {failure ? <p role="alert" className="text-sm text-destructive">{failure}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" disabled={pending} onClick={promote}>
            {pending ? "Saving…" : "Make default"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// The page's bulk actions: copy last month, promote this month's overrides to
// defaults and "Edit all".
export function BudgetToolbar({
  month,
  isCurrentMonth,
  overrideCount,
  onEditAll,
}: {
  month: MonthKey;
  isCurrentMonth: boolean;
  overrideCount: number;
  onEditAll: () => void;
}) {
  const [dialog, setDialog] = React.useState<"copy" | "promote" | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => setDialog("copy")}>
        <CopyPlus aria-hidden />
        Copy from last month
      </Button>
      {overrideCount > 0 ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setDialog("promote")}>
          <PinIcon aria-hidden />
          Make these the defaults
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="sm" onClick={onEditAll}>
        <ListChecks aria-hidden />
        Edit all
      </Button>
      {dialog === "copy" ? <CopyDialog month={month} isCurrentMonth={isCurrentMonth} onOpenChange={() => setDialog(null)} /> : null}
      {dialog === "promote" ? <PromoteDialog month={month} overrides={overrideCount} onOpenChange={() => setDialog(null)} /> : null}
    </div>
  );
}
