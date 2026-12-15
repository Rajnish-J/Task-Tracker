"use client";

import * as React from "react";
import Link from "next/link";
import { Pencil, PiggyBank, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { setBudget } from "@/app/finance-actions";
import { BudgetEditAll, type EditAllEntry } from "@/components/finance/budgets/budget-edit-all";
import { BudgetToolbar } from "@/components/finance/budgets/budget-toolbar";
import { BudgetDialog, type BudgetDialogTarget } from "@/components/finance/budgets/budget-dialog";
import { BudgetMeter, BUDGET_PCT_TEXT } from "@/components/finance/budgets/budget-meter";
import { Button } from "@/components/ui/button";
import {
  applyBudgetEdit,
  budgetLevel,
  daysLeftHint,
  summariseBudgets,
  type BudgetCandidate,
  type BudgetEdit,
  type BudgetsView,
  type ResolvedBudget,
  type UnbudgetedCandidate,
} from "@/lib/finance/budgets";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth } from "@/lib/finance/month";
import { minorToInput } from "@/lib/finance/transaction-form";
import { cn } from "@/lib/utils";

function transactionsHref(view: BudgetsView, categoryId: string) {
  const params = new URLSearchParams();
  if (!view.isCurrentMonth) params.set("month", view.month);
  params.set("category", categoryId);
  return `/finance/transactions?${params.toString()}`;
}

// Opens the add dialog on this page for the category (the ?add= deep link).
function addHref(view: BudgetsView, categoryId: string) {
  const params = new URLSearchParams();
  if (!view.isCurrentMonth) params.set("month", view.month);
  params.set("add", "expense");
  params.set("category", categoryId);
  return `/finance/budgets?${params.toString()}`;
}

function Name({ icon, name }: { icon: string | null; name: string }) {
  return (
    <span className="min-w-0 truncate font-medium">
      {icon ? (
        <span aria-hidden className="mr-1.5">
          {icon}
        </span>
      ) : null}
      {name}
    </span>
  );
}

function SummaryItem({ label, value, tone }: { label: string; value: string; tone?: "over" }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("truncate text-lg font-semibold tabular-nums", tone === "over" && "text-destructive")}>{value}</dd>
    </div>
  );
}

// Budget vs actual for one month (spec 8 FT-BUDGET-02): a summary strip, one
// row per budgeted category (a card on phones), spend that has no budget and
// the categories that could take one. The strip and rows are computed from the
// rows below, so an edit moves every figure and meter at once.
export function BudgetTable({ view, today }: { view: BudgetsView; today: string }) {
  const [rows, applyOptimistic] = React.useOptimistic(
    view.rows,
    (current: ResolvedBudget[], edit: BudgetEdit) => current.map((row) => applyBudgetEdit(row, edit)),
  );
  const [dialog, setDialog] = React.useState<{ key: number; target: BudgetDialogTarget } | null>(null);
  const [suggesting, startSuggest] = React.useTransition();
  const [editingAll, setEditingAll] = React.useState(false);

  const summary = summariseBudgets(rows);
  const hint = daysLeftHint(view.month, today, summary.remainingMinor);

  function openDialog(target: BudgetDialogTarget) {
    setDialog((current) => ({ key: (current?.key ?? 0) + 1, target }));
  }

  const targetOf = (item: ResolvedBudget | BudgetCandidate | UnbudgetedCandidate): BudgetDialogTarget => ({
    categoryId: item.categoryId,
    name: item.name,
    icon: item.icon,
    defaultMinor: "defaultMinor" in item ? item.defaultMinor : null,
    overrideMinor: "overrideMinor" in item ? item.overrideMinor : null,
    suggestionMinor: "suggestionMinor" in item ? item.suggestionMinor : null,
  });

  function useSuggestion(item: BudgetCandidate) {
    if (item.suggestionMinor === null) return;
    const amount = item.suggestionMinor;
    startSuggest(async () => {
      const result = await setBudget({ categoryId: item.categoryId, amount: minorToInput(amount), scope: "default", month: view.month });
      if (!result.ok) toast.error(result.message);
      else toast.success(`${item.name} budget set to ${formatMoney(amount)}`);
    });
  }

  const hasAnything = rows.length > 0 || view.unbudgeted.length > 0 || view.others.length > 0;
  const overrideCount = rows.filter((row) => row.source === "override").length;

  if (editingAll) {
    const entries: EditAllEntry[] = [
      ...rows.map((row) => ({ categoryId: row.categoryId, name: row.name, icon: row.icon, currentMinor: row.budgetMinor })),
      ...view.unbudgeted.map((item) => ({ categoryId: item.categoryId, name: item.name, icon: item.icon, currentMinor: null })),
      ...view.others.map((item) => ({ categoryId: item.categoryId, name: item.name, icon: item.icon, currentMinor: null })),
    ];
    return (
      <BudgetEditAll month={view.month} entries={entries} hasOverrides={overrideCount > 0} onDone={() => setEditingAll(false)} />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {hasAnything ? (
        <BudgetToolbar month={view.month} isCurrentMonth={view.isCurrentMonth} overrideCount={overrideCount} onEditAll={() => setEditingAll(true)} />
      ) : null}
      {rows.length > 0 ? (
        <section aria-label={`${formatMonth(view.month)} summary`} className="rounded-xl border bg-card/80 p-4 backdrop-blur">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <SummaryItem label="Budgeted" value={formatMoney(summary.budgetedMinor)} />
            <SummaryItem label="Spent" value={formatMoney(summary.spentMinor)} />
            <SummaryItem
              label={summary.remainingMinor < 0 ? "Over by" : "Remaining"}
              value={formatMoney(Math.abs(summary.remainingMinor))}
              tone={summary.remainingMinor < 0 ? "over" : undefined}
            />
            <SummaryItem
              label="Over budget"
              value={summary.overCount === 0 ? "None" : `${summary.overCount} ${summary.overCount === 1 ? "category" : "categories"}`}
              tone={summary.overCount > 0 ? "over" : undefined}
            />
          </dl>
          {hint ? <p className="mt-3 text-sm text-muted-foreground">{hint}</p> : null}
        </section>
      ) : null}

      {rows.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const level = budgetLevel(row.pct);
            const pct = Math.round(row.pct);
            return (
              <li
                key={row.categoryId}
                className="relative flex flex-col gap-2 rounded-xl border bg-card/80 p-4 backdrop-blur transition-colors hover:bg-muted/40 md:grid md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] md:items-center md:gap-6"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <Link
                    href={transactionsHref(view, row.categoryId)}
                    className="flex min-w-0 items-center gap-2 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                  >
                    <Name icon={row.icon} name={row.name} />
                  </Link>
                  <span className="w-fit rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    {row.source === "override" ? "This month only" : "Default"}
                  </span>
                </div>

                <div className="flex min-w-0 flex-col gap-1.5">
                  <BudgetMeter name={row.name} spentMinor={row.spentMinor} budgetMinor={row.budgetMinor} pct={row.pct} />
                  <p className="flex flex-wrap justify-between gap-x-3 text-xs tabular-nums text-muted-foreground">
                    <span>
                      {formatMoney(row.spentMinor)} of {formatMoney(row.budgetMinor)}
                      <span className={cn("ml-2 font-medium", BUDGET_PCT_TEXT[level])}>{pct}%</span>
                    </span>
                    <span className={cn(row.remainingMinor < 0 && "font-medium text-destructive")}>
                      {row.remainingMinor < 0 ? (
                        <>
                          <TriangleAlert className="mr-1 inline size-3" aria-hidden />
                          Over by {formatMoney(-row.remainingMinor)}
                        </>
                      ) : (
                        `${formatMoney(row.remainingMinor)} left`
                      )}
                    </span>
                  </p>
                </div>

                <div className="relative z-10 flex gap-1 self-start md:self-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    nativeButton={false}
                    render={<Link href={addHref(view, row.categoryId)} scroll={false} aria-label={`Add ${row.name} expense`} />}
                  >
                    <Plus aria-hidden />
                    Add
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => openDialog(targetOf(row))}
                    aria-label={`Edit ${row.name} budget`}
                  >
                    <Pencil aria-hidden />
                    Edit
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {view.unbudgeted.length > 0 ? (
        <section aria-labelledby="unbudgeted-heading" className="flex flex-col gap-3">
          <div>
            <h2 id="unbudgeted-heading" className="text-base font-semibold">
              Spending with no budget
            </h2>
            <p className="text-sm text-muted-foreground">Categories you spent in this month that have no limit.</p>
          </div>
          <ul className="flex flex-col gap-2">
            {view.unbudgeted.map((item) => (
              <li key={item.categoryId} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card/80 p-3 backdrop-blur">
                <Link href={transactionsHref(view, item.categoryId)} className="flex min-w-0 flex-1 basis-40 flex-col outline-none focus-visible:underline">
                  <Name icon={item.icon} name={item.name} />
                  <span className="text-xs tabular-nums text-muted-foreground">{formatMoney(item.spentMinor)} spent</span>
                </Link>
                <Suggestion item={item} pending={suggesting} onUse={useSuggestion} />
                <Button type="button" variant="outline" size="sm" onClick={() => openDialog(targetOf(item))}>
                  <Plus aria-hidden />
                  Set budget
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {view.others.length > 0 ? (
        <section aria-labelledby="others-heading" className="flex flex-col gap-3">
          <div>
            <h2 id="others-heading" className="text-base font-semibold">
              {rows.length === 0 && view.unbudgeted.length === 0 ? "Set your first budget" : "More categories"}
            </h2>
            <p className="text-sm text-muted-foreground">A monthly limit per expense category. Amounts are yours to choose.</p>
          </div>
          <ul className="flex flex-col gap-2">
            {view.others.map((item) => (
              <li key={item.categoryId} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card/80 p-3 backdrop-blur">
                <div className="flex min-w-0 flex-1 basis-40 items-center">
                  <Name icon={item.icon} name={item.name} />
                </div>
                <Suggestion item={item} pending={suggesting} onUse={useSuggestion} />
                <Button type="button" variant="outline" size="sm" onClick={() => openDialog(targetOf(item))}>
                  <Plus aria-hidden />
                  Set budget
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!hasAnything ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center">
          <PiggyBank className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">No expense categories yet</p>
          <p className="text-sm text-muted-foreground">Add an expense category in Settings, then set a monthly limit for it here.</p>
        </div>
      ) : null}

      {dialog ? (
        <BudgetDialog
          key={dialog.key}
          target={dialog.target}
          month={view.month}
          onOptimistic={applyOptimistic}
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
        />
      ) : null}
    </div>
  );
}

// "Avg last 6 months: ₹X" with a one-click Use that sets the default.
function Suggestion({
  item,
  pending,
  onUse,
}: {
  item: BudgetCandidate;
  pending: boolean;
  onUse: (item: BudgetCandidate) => void;
}) {
  if (item.suggestionMinor === null) return null;
  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground">
      Avg last 6 months: <span className="tabular-nums">{formatMoney(item.suggestionMinor)}</span>
      <Button type="button" variant="secondary" size="xs" disabled={pending} onClick={() => onUse(item)}>
        Use
      </Button>
    </span>
  );
}
