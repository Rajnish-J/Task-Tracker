"use client";

import * as React from "react";
import { Lightbulb, Plus, X } from "lucide-react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useRuleDialog } from "@/components/finance/recurring/rule-dialog-provider";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/finance/money";
import { addMonths, currentMonth } from "@/lib/finance/month";
import { ordinal, type RuleSuggestion } from "@/lib/finance/recurring";
import { minorToInput } from "@/lib/finance/transaction-form";

const STORAGE_KEY = "finance-dismissed-recurring-suggestions";
const EMPTY: readonly string[] = [];

// Dismissals live in localStorage, read through useSyncExternalStore so the
// server render and the first client render agree (nothing dismissed).
let cache: { raw: string | null; value: readonly string[] } = { raw: null, value: EMPTY };

function readDismissed(): readonly string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cache.raw) return cache.value;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const value = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : EMPTY;
    cache = { raw, value };
    return value;
  } catch {
    return EMPTY;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("finance-suggestions-changed", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("finance-suggestions-changed", onChange);
  };
}

function dismiss(key: string, current: readonly string[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...current, key]));
  } catch {
    // Private mode or a full quota: it just comes back next time.
  }
  window.dispatchEvent(new Event("finance-suggestions-changed"));
}

// "Looks recurring" (spec 9 FT-RECUR-04): payments found in the last six
// months of history. Create rule opens the rule dialog prefilled; nothing is
// ever created on its own. Dismissals are remembered in this browser.
export function Suggestions({ suggestions }: { suggestions: RuleSuggestion[] }) {
  const { today } = useFinanceShell();
  const { data } = useTransactionDialog();
  const { openCreate } = useRuleDialog();
  const dismissed = React.useSyncExternalStore(subscribe, readDismissed, () => EMPTY);

  // Suggestions about an archived account or category can't become rules.
  const visible = suggestions.filter(
    (item) =>
      !dismissed.includes(item.key) &&
      data.accounts.some((account) => account.id === item.accountId && !account.archived) &&
      data.categories.some((category) => category.id === item.categoryId && !category.archived),
  );
  if (visible.length === 0) return null;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
          Looks recurring
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {visible.map((item) => {
            const category = data.categories.find((c) => c.id === item.categoryId);
            return (
              <li key={item.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span aria-hidden className="mr-1.5">
                    {category?.icon ?? "🔁"}
                  </span>
                  <span className="font-medium">{item.description}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {" "}
                    · ~{formatMoney(item.amountMinor)} on the {ordinal(item.dayOfMonth)} · seen {item.monthsSeen} of{" "}
                    {item.windowMonths} months
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    onClick={() =>
                      openCreate({
                        kind: item.kind,
                        amount: minorToInput(item.amountMinor),
                        accountId: item.accountId,
                        categoryId: item.categoryId,
                        subcategoryId: item.subcategoryId ?? "",
                        description: item.description,
                        dayOfMonth: String(item.dayOfMonth),
                        // History already covers this month and the ones before it.
                        startMonth: addMonths(currentMonth(today), 1),
                      })
                    }
                  >
                    <Plus />
                    Create rule
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Dismiss ${item.description}`}
                    onClick={() => dismiss(item.key, dismissed)}
                  >
                    <X />
                    Dismiss
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
