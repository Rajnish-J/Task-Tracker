"use client";

import * as React from "react";
import { toast } from "sonner";

import { setBudgetsBulk } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseMoneyInput } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { minorToInput } from "@/lib/finance/transaction-form";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { cn } from "@/lib/utils";

export type EditAllEntry = { categoryId: string; name: string; icon: string | null; currentMinor: number | null };

// "Edit all" (spec 8 FT-BUDGET-04): one input per category and one Save, in a
// single database transaction. A blank row is left as it is; a row you didn't
// touch isn't sent.
export function BudgetEditAll({
  month,
  entries,
  hasOverrides,
  onDone,
}: {
  month: MonthKey;
  entries: EditAllEntry[];
  hasOverrides: boolean;
  onDone: () => void;
}) {
  const [values, setValues] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(entries.map((entry) => [entry.categoryId, entry.currentMinor === null ? "" : minorToInput(entry.currentMinor)])),
  );
  const [scope, setScope] = React.useState<"default" | "month">(hasOverrides ? "month" : "default");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [failure, setFailure] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const monthName = formatMonth(month);

  function save(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const items: { categoryId: string; amount: string }[] = [];
    for (const entry of entries) {
      const raw = (values[entry.categoryId] ?? "").trim();
      const initial = entry.currentMinor === null ? "" : minorToInput(entry.currentMinor);
      if (raw === "" || raw === initial) continue;
      const minor = parseMoneyInput(raw);
      if (minor === null || minor < FINANCE_LIMITS.minAmountMinor || minor > FINANCE_LIMITS.maxAmountMinor) {
        nextErrors[entry.categoryId] = "Enter an amount from ₹0.01 to ₹1 crore.";
      } else {
        items.push({ categoryId: entry.categoryId, amount: raw });
      }
    }
    setErrors(nextErrors);
    setFailure(null);
    if (Object.keys(nextErrors).length > 0) return;
    if (items.length === 0) {
      onDone();
      return;
    }
    startTransition(async () => {
      const result = await setBudgetsBulk({ scope, month, items });
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      toast.success(`${result.data.saved} ${result.data.saved === 1 ? "budget" : "budgets"} saved`);
      onDone();
    });
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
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
              onClick={() => setScope(value)}
              className={cn(
                "cursor-pointer rounded-md px-3 py-1 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                scope === value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Leave a row empty to keep it as it is.</p>
      </div>

      <ul className="flex flex-col gap-2">
        {entries.map((entry) => {
          const id = `edit-all-${entry.categoryId}`;
          return (
            <li key={entry.categoryId} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border bg-card/80 p-3">
              <label htmlFor={id} className="min-w-0 flex-1 basis-40 truncate font-medium">
                {entry.icon ? <span aria-hidden className="mr-1.5">{entry.icon}</span> : null}
                {entry.name}
              </label>
              <div className="flex flex-col gap-1">
                <Input
                  id={id}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="₹0"
                  className="w-36 tabular-nums"
                  value={values[entry.categoryId] ?? ""}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, [entry.categoryId]: event.target.value }));
                    setErrors((current) => {
                      const next = { ...current };
                      delete next[entry.categoryId];
                      return next;
                    });
                  }}
                  aria-invalid={Boolean(errors[entry.categoryId])}
                  aria-describedby={errors[entry.categoryId] ? `${id}-error` : undefined}
                />
                {errors[entry.categoryId] ? (
                  <p id={`${id}-error`} className="text-xs text-destructive">
                    {errors[entry.categoryId]}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {failure ? <p role="alert" className="text-sm text-destructive">{failure}</p> : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save all"}
        </Button>
      </div>
    </form>
  );
}
