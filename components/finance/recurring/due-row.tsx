"use client";

import * as React from "react";
import { Check, SkipForward } from "lucide-react";
import { toast } from "sonner";

import { postOccurrence, skipOccurrence } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import { currentMonth, formatDayMonth, formatMonth } from "@/lib/finance/month";
import type { DueRecurringItem } from "@/lib/finance/recurring-queries";

// One due item with its editable amount and Post / Skip. Shared by the
// Overview's "Due this month" card and the Recurring page, so posting from
// either does exactly the same thing. A post revalidates every finance page.

// "₹1,234.50" → "1234.50", the editable form of an amount.
export function toInput(minor: number): string {
  const rupees = Math.trunc(minor / 100);
  const paise = minor % 100;
  return paise === 0 ? String(rupees) : `${rupees}.${String(paise).padStart(2, "0")}`;
}

export function itemLabel(item: DueRecurringItem): string {
  const { rule } = item;
  if (rule.description) return rule.description;
  if (rule.kind === "transfer") return `Transfer to ${rule.toAccountName ?? "account"}`;
  return rule.categoryName ?? "Recurring item";
}

export function DueRow({ item, today }: { item: DueRecurringItem; today: string }) {
  const [amount, setAmount] = React.useState(() => toInput(item.rule.amountMinor));
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [action, setAction] = React.useState<"post" | "skip" | null>(null);
  const amountId = React.useId();
  const label = itemLabel(item);
  const missed = item.month !== currentMonth(today);

  function post() {
    const amountMinor = parseMoneyInput(amount);
    if (amountMinor === null || amountMinor <= 0) {
      setError("Enter an amount above zero.");
      return;
    }
    setError(null);
    setAction("post");
    startTransition(async () => {
      const result = await postOccurrence({
        ruleId: item.ruleId,
        month: item.month,
        amountMinor: amountMinor === item.rule.amountMinor ? undefined : amountMinor,
      });
      if (!result.ok) {
        setError(result.fieldErrors.amountMinor ?? result.message);
        return;
      }
      toast.success(`${label} posted`, {
        description: `${formatMoney(result.data.amountMinor)} on ${formatDayMonth(result.data.occurredOn)}.`,
      });
    });
  }

  function skip() {
    setError(null);
    setAction("skip");
    startTransition(async () => {
      const result = await skipOccurrence({ ruleId: item.ruleId, month: item.month });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast(`${label} skipped for ${formatMonth(item.month)}`);
    });
  }

  return (
    <li className="flex flex-col gap-2 rounded-lg border bg-background/40 p-2.5">
      <div className="flex items-start gap-2">
        <span aria-hidden className="mt-0.5 text-base leading-none">
          {item.rule.categoryIcon ?? "🔁"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">
            Due {formatDayMonth(item.dueOn)}
            {missed ? <span className="ml-1 text-amber-700 dark:text-amber-400">· missed</span> : null} ·{" "}
            {item.rule.kind === "transfer"
              ? `${item.rule.accountName} → ${item.rule.toAccountName ?? "account"}`
              : item.rule.accountName}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <label htmlFor={amountId} className="sr-only">
          Amount for {label}
        </label>
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-xs text-muted-foreground">
            ₹
          </span>
          <Input
            id={amountId}
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={error ? true : undefined}
            disabled={pending}
            className="h-7 pl-5 text-sm tabular-nums"
          />
        </div>
        <Button type="button" size="sm" onClick={post} disabled={pending}>
          <Check />
          {pending && action === "post" ? "Posting…" : "Post"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={skip} disabled={pending}>
          <SkipForward />
          {pending && action === "skip" ? "Skipping…" : "Skip"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}

