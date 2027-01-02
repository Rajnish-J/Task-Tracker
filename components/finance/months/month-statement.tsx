"use client";

import * as React from "react";
import { MoreHorizontal, Pencil, Trash2, X } from "lucide-react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import {
  accountLine,
  Amount,
  categoryLine,
  RowBadges,
  RowIcon,
  rowLabel,
} from "@/components/finance/transaction-row-parts";
import { useDeleteTransactions } from "@/components/finance/use-delete-transactions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth, formatMonth, type MonthKey } from "@/lib/finance/month";
import type { Statement, StatementDay, StatementRow } from "@/lib/finance/months";
import type { TransactionRow } from "@/lib/finance/transaction-queries";
import { formatTimeValue } from "@/lib/time-of-day";
import { cn } from "@/lib/utils";

// The month statement body (spec 6 FT-MONTH-02): an opening line, each day's
// transactions with the running balance after each, category totals,
// balance adjustments and the closing line. Rows open the shared edit dialog
// and delete with Undo, exactly like the Transactions page.

const NO_CATEGORY = "__none";

function dayHeading(date: string): string {
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
  return `${weekday}, ${formatDayMonth(date)}`;
}

function categoryKey(row: TransactionRow): string {
  return row.categoryId ?? NO_CATEGORY;
}

export function MonthStatement({
  statement,
  month,
  previous,
  next,
  isInProgress,
  accountId,
}: {
  statement: Statement<TransactionRow>;
  month: MonthKey;
  // The month before (null in the first month of history) and the one after.
  previous: MonthKey | null;
  next: MonthKey;
  isInProgress: boolean;
  // The account the statement is scoped to, or null for all accounts.
  accountId: string | null;
}) {
  const { openAdd, openEdit } = useTransactionDialog();
  const { today } = useFinanceShell();
  const { remove } = useDeleteTransactions();
  const [category, setCategory] = React.useState<string | null>(null);

  // A category that disappears after an edit stops filtering.
  const activeCategory = statement.categories.find((c) => (c.categoryId ?? NO_CATEGORY) === category) ?? null;
  const days: StatementDay<TransactionRow>[] = activeCategory
    ? statement.days.flatMap((day) => {
        const items = day.items.filter((item) => categoryKey(item.row) === category);
        return items.length > 0 ? [{ ...day, items }] : [];
      })
    : statement.days;

  const removeRow = (row: TransactionRow) => {
    void remove([{ id: row.id, label: rowLabel(row), amountMinor: row.amountMinor }]);
  };

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="statement-transactions" className="flex flex-col gap-2">
        <h2 id="statement-transactions" className="sr-only">
          Transactions
        </h2>

        <div className="flex items-baseline justify-between gap-4 rounded-xl border bg-muted/40 px-4 py-3">
          <span className="text-sm">
            {previous ? `Carried forward from ${formatMonth(previous)}` : "Opening balance"}
          </span>
          <span className={cn("font-semibold tabular-nums", statement.opening < 0 && "text-destructive")}>
            {formatMoney(statement.opening)}
          </span>
        </div>

        {activeCategory ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Showing</span>
            <Button variant="secondary" size="sm" onClick={() => setCategory(null)} className="print:hidden">
              {activeCategory.icon} {activeCategory.name}
              <X aria-hidden />
              <span className="sr-only">Clear category filter</span>
            </Button>
          </div>
        ) : null}

        {statement.days.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-10 text-center">
            <p className="font-medium">No transactions in {formatMonth(month)}</p>
            <p className="text-sm text-muted-foreground">
              {formatMoney(statement.closing)} carried through to {formatMonth(next)}.
            </p>
            <Button
              className="mt-2 print:hidden"
              onClick={() => openAdd({ occurredOn: statementDate(month, today) })}
            >
              Add transaction
            </Button>
          </div>
        ) : days.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            No transactions in this category.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div
              aria-hidden
              className="hidden grid-cols-[1fr_7rem_8rem_2rem] gap-3 px-4 text-xs text-muted-foreground md:grid print:grid"
            >
              <span>Transaction</span>
              <span className="text-right">Amount</span>
              <span className="text-right">Balance</span>
              <span />
            </div>
            {days.map((day) => (
              <section key={day.date} aria-label={dayHeading(day.date)} className="flex flex-col gap-1.5">
                <h3 className="flex items-center justify-between gap-3 px-1 text-xs font-semibold">
                  {dayHeading(day.date)}
                  <span className="flex gap-3 font-normal text-muted-foreground tabular-nums">
                    {day.spentMinor > 0 ? <span>Spent {formatMoney(day.spentMinor)}</span> : null}
                    {day.incomeMinor > 0 ? <span>Income {formatMoney(day.incomeMinor)}</span> : null}
                  </span>
                </h3>
                <ul className="flex flex-col overflow-hidden rounded-xl border">
                  {day.items.map((item) => (
                    <StatementLine
                      key={item.row.id}
                      item={item}
                      accountId={accountId}
                      onEdit={openEdit}
                      onDelete={removeRow}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        <div className="flex items-baseline justify-between gap-4 rounded-xl border bg-muted/40 px-4 py-3">
          <span className="text-sm">
            {isInProgress ? "Remaining so far" : `Remaining, carried to ${formatMonth(next)}`}
          </span>
          <span className={cn("text-lg font-semibold tabular-nums", statement.closing < 0 && "text-destructive")}>
            {formatMoney(statement.closing)}
          </span>
        </div>
        {accountId === null && statement.days.some((d) => d.items.some((i) => i.row.kind === "transfer")) ? (
          <p className="px-1 text-xs text-muted-foreground">
            Transfers between your accounts have no net effect on the combined balance.
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="statement-categories" className="flex flex-col gap-2">
          <h2 id="statement-categories" className="text-sm font-semibold">
            Spent by category
          </h2>
          {statement.categories.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing spent this month.</p>
          ) : (
            <ul className="flex flex-col overflow-hidden rounded-xl border">
              {statement.categories.map((entry) => {
                const key = entry.categoryId ?? NO_CATEGORY;
                const selected = key === category;
                return (
                  <li key={key} className="border-b last:border-b-0">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCategory(selected ? null : key)}
                      className={cn(
                        "flex w-full cursor-pointer flex-col gap-1.5 px-3 py-2.5 text-left text-sm outline-none hover:bg-muted/40 focus-visible:bg-muted/40 print:cursor-auto",
                        selected && "bg-muted/60",
                      )}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="truncate">
                          {entry.icon} {entry.name}
                        </span>
                        <span className="tabular-nums">
                          {formatMoney(entry.spentMinor)}
                          <span className="ml-2 text-xs text-muted-foreground">{entry.sharePct}%</span>
                        </span>
                      </span>
                      <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-foreground/70" style={{ width: `${entry.sharePct}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="statement-adjustments" className="flex flex-col gap-2">
          <h2 id="statement-adjustments" className="text-sm font-semibold">
            Balance adjustments
          </h2>
          {statement.adjustments.length === 0 ? (
            <p className="text-sm text-muted-foreground">None this month.</p>
          ) : (
            <ul className="flex flex-col overflow-hidden rounded-xl border">
              {statement.adjustments.map(({ row }) => (
                <li key={row.id} className="flex items-center justify-between gap-3 border-b px-3 py-2.5 text-sm last:border-b-0">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{row.description ?? "Balance adjustment"}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDayMonth(row.occurredOn)} · {row.accountName}
                    </span>
                  </span>
                  <span className="font-medium tabular-nums">{formatMoney(row.amountMinor, { sign: true })}</span>
                </li>
              ))}
            </ul>
          )}
          {statement.adjustments.length > 0 ? (
            <p className="px-1 text-xs text-muted-foreground">
              Total {formatMoney(statement.adjustmentsMinor, { sign: true })}, included in the balance above.
            </p>
          ) : null}
        </section>
      </div>
      <PrintStyles />
    </div>
  );
}

// Add (dated in this month), Export and Print. Print hides the app chrome via
// the print: classes in the shell. Export downloads this month as Excel
// (FT-SET-05).
export function StatementActions({ month }: { month: MonthKey }) {
  const { openAdd } = useTransactionDialog();
  const { today } = useFinanceShell();
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden" role="group" aria-label="Statement actions">
      <Button variant="outline" onClick={() => openAdd({ occurredOn: statementDate(month, today) })}>
        Add transaction
      </Button>
      <Button
        variant="outline"
        nativeButton={false}
        render={<a href={`/finance/settings/export?format=xlsx&from=${month}&to=${month}`} download />}
      >
        Export this month
      </Button>
      <Button variant="outline" onClick={() => window.print()}>
        Print
      </Button>
    </div>
  );
}

// The shell is a fixed, scrolling card on screen; when printing, let the page
// flow so every row lands on paper (the viewport is a ScrollArea, which clips).
function PrintStyles() {
  return (
    <style>{`@media print {
      html, body { height: auto !important; overflow: visible !important; }
      [data-slot="scroll-area-viewport"] { overflow: visible !important; height: auto !important; max-height: none !important; }
    }`}</style>
  );
}

// Today for the current month, otherwise the month's last day.
function statementDate(month: MonthKey, today: string): string {
  if (today.startsWith(month)) return today;
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

function StatementLine({
  item,
  accountId,
  onEdit,
  onDelete,
}: {
  item: StatementRow<TransactionRow>;
  accountId: string | null;
  onEdit: (row: TransactionRow) => void;
  onDelete: (row: TransactionRow) => void;
}) {
  const { row, balanceAfter, effectMinor } = item;
  // One account's statement shows a transfer as − or + for its side.
  const sided = row.kind === "transfer" && accountId !== null;
  return (
    <li
      onClick={() => onEdit(row)}
      className="grid cursor-pointer grid-cols-[1fr_auto_2rem] items-center gap-x-3 border-b px-3 py-2.5 last:border-b-0 hover:bg-muted/40 md:grid-cols-[1fr_7rem_8rem_2rem] md:px-4 print:cursor-auto"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <RowIcon row={row} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium">{rowLabel(row)}</span>
          <span className="truncate text-xs text-muted-foreground">
            {row.occurredTime ? `${formatTimeValue(row.occurredTime)} · ` : null}
            {categoryLine(row)} · {accountLine(row)}
          </span>
          <RowBadges row={row} />
        </span>
      </span>
      <span className="flex flex-col items-end md:contents">
        {sided ? (
          <span className="text-right text-sm font-medium tabular-nums">{formatMoney(effectMinor, { sign: true })}</span>
        ) : (
          <Amount row={row} className="text-right text-sm" />
        )}
        <span className="text-right text-xs text-muted-foreground tabular-nums md:text-sm">
          <span className="md:hidden">bal </span>
          {formatMoney(balanceAfter)}
        </span>
      </span>
      <span onClick={(event) => event.stopPropagation()} className="flex justify-end print:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${rowLabel(row)}`}
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem onClick={() => onEdit(row)}>
              <Pencil />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(row)}>
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </li>
  );
}
