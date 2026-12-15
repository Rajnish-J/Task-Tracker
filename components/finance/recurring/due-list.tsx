"use client";

import * as React from "react";
import { toast } from "sonner";

import { postOccurrence } from "@/app/finance-actions";
import { DueRow } from "@/components/finance/recurring/due-row";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatMoney, sumMinor } from "@/lib/finance/money";
import { formatDayMonth } from "@/lib/finance/month";
import type { DueRecurringItem, UpcomingRecurringItem } from "@/lib/finance/recurring-queries";
import { ruleLabel } from "@/components/finance/recurring/rules-table";

// "Due this month" (spec 9 FT-RECUR-03): the same cards as the Overview, plus
// "Post all" behind a confirmation. Post all posts every item at its rule's
// amount, one after another; an item that fails is reported and left due.
export function DueList({ due, today }: { due: DueRecurringItem[]; today: string }) {
  const [confirming, setConfirming] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const total = sumMinor(due.map((item) => item.rule.amountMinor));

  function postAll() {
    startTransition(async () => {
      let posted = 0;
      let failure: string | null = null;
      for (const item of due) {
        const result = await postOccurrence({ ruleId: item.ruleId, month: item.month });
        if (result.ok) posted += 1;
        else failure ??= `${ruleLabel(item.rule)}: ${result.fieldErrors.amountMinor ?? result.message}`;
      }
      setConfirming(false);
      if (posted > 0) toast.success(`${posted} ${posted === 1 ? "item" : "items"} posted`);
      if (failure) toast.error(failure);
    });
  }

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Due this month</CardTitle>
        {due.length > 1 ? (
          <CardAction>
            <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>
              Post all
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {due.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">Nothing due right now.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-muted-foreground tabular-nums">
              {due.length} {due.length === 1 ? "item" : "items"} · {formatMoney(total)}
            </p>
            <ul className="grid gap-2 md:grid-cols-2">
              {due.map((item) => (
                <DueRow key={`${item.ruleId}|${item.month}`} item={item} today={today} />
              ))}
            </ul>
          </>
        )}
      </CardContent>
      <Dialog open={confirming} onOpenChange={(open) => !pending && setConfirming(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Post all {due.length} items?</DialogTitle>
            <DialogDescription>
              Each one is posted at its usual amount, dated on its due day, for {formatMoney(total)} in all. Amounts you
              edited above are not used.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" disabled={pending} />}>Cancel</DialogClose>
            <Button onClick={postAll} disabled={pending}>
              {pending ? "Posting…" : "Post all"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// "Upcoming (next 30 days)": read-only.
export function UpcomingList({ items }: { items: UpcomingRecurringItem[] }) {
  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Upcoming (next 30 days)</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">Nothing coming up in the next 30 days.</p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {items.map((item) => (
              <li key={`${item.ruleId}|${item.month}`} className="flex items-center gap-3 py-2">
                <span className="w-16 shrink-0 text-muted-foreground tabular-nums">{formatDayMonth(item.dueOn)}</span>
                <span className="min-w-0 flex-1 truncate">
                  <span aria-hidden className="mr-1.5">
                    {item.rule.categoryIcon ?? "🔁"}
                  </span>
                  {ruleLabel(item.rule)}
                  {item.rule.mode === "auto" ? <span className="ml-1.5 text-xs text-muted-foreground">auto</span> : null}
                </span>
                <span className="tabular-nums">
                  {item.rule.kind === "income" ? "+" : ""}
                  {formatMoney(item.rule.amountMinor)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
