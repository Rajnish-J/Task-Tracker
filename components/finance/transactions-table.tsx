"use client";

import * as React from "react";
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Copy, MoreHorizontal, Pencil, Repeat, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { loadMoreTransactions } from "@/app/finance-actions";
import {
  accountLine,
  Amount,
  categoryLine,
  RowBadges,
  RowIcon,
  rowLabel,
} from "@/components/finance/transaction-row-parts";
import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useRuleDialog } from "@/components/finance/recurring/rule-dialog-provider";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { TransactionsBulkBar } from "@/components/finance/transactions-bulk-bar";
import { useDeleteTransactions } from "@/components/finance/use-delete-transactions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { selectionRange } from "@/lib/finance/bulk-selection";
import { startMonthFromTransaction } from "@/lib/finance/recurring";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth } from "@/lib/finance/month";
import { minorToInput } from "@/lib/finance/transaction-form";
import { groupByDay, type DayGroup } from "@/lib/finance/transaction-filters";
import type { TransactionRow } from "@/lib/finance/transaction-queries";
import { formatTimeValue } from "@/lib/time-of-day";
import { cn } from "@/lib/utils";

const column = createColumnHelper<TransactionRow>();

// The day header: "Thu, 10 Dec" with the day's income and spent.
function dayHeading(date: string): string {
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
  return `${weekday}, ${formatDayMonth(date)}`;
}

function DaySubtotal({ group }: { group: DayGroup<TransactionRow> }) {
  if (group.incomeMinor === 0 && group.spentMinor === 0) return null;
  return (
    <span className="flex gap-3 text-xs font-normal text-muted-foreground tabular-nums">
      {group.spentMinor > 0 ? <span>Spent {formatMoney(group.spentMinor)}</span> : null}
      {group.incomeMinor > 0 ? <span>Income {formatMoney(group.incomeMinor)}</span> : null}
    </span>
  );
}

// A click that belongs to a control inside a row (checkbox, menu) must not
// also open the row.
const stopRowClick = (event: React.SyntheticEvent) => event.stopPropagation();

// The Transactions list (spec 5 FT-TXN-04): a react-table on md and up and a
// card list on phones, both grouped by day with a daily subtotal. State is
// keyed by the filters in the URL, so changing a filter starts a fresh list.
// "Load more" fetches the next 100 rows with the cursor.
export function TransactionsTable({
  initialRows,
  initialCursor,
  search,
  hasFilters,
  readOnly = false,
}: {
  initialRows: TransactionRow[];
  initialCursor: string | null;
  // The page's query string, sent with the cursor so the server re-parses the same filters.
  search: string;
  hasFilters: boolean;
  // History only: no selecting, editing or deleting (an archived account's page).
  readOnly?: boolean;
}) {
  const { openAdd, openEdit } = useTransactionDialog();
  const { today } = useFinanceShell();
  const { remove } = useDeleteTransactions();
  const [rows, setRows] = React.useState(initialRows);
  const [cursor, setCursor] = React.useState(initialCursor);
  const [loading, startLoading] = React.useTransition();
  const [selected, setSelected] = React.useState<ReadonlySet<string>>(new Set());

  // A refresh (after an add, edit or delete) hands over new first-page rows.
  React.useEffect(() => {
    setRows(initialRows);
    setCursor(initialCursor);
    setSelected((current) => {
      const ids = new Set(initialRows.map((row) => row.id));
      const kept = [...current].filter((id) => ids.has(id));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [initialRows, initialCursor]);

  // Shift-click selects (or clears) everything between the last clicked row
  // and this one. The key is read on mouse down, before the checkbox toggles.
  const shiftHeld = React.useRef(false);
  const anchor = React.useRef<string | null>(null);
  const rememberShift = React.useCallback((event: React.MouseEvent) => {
    shiftHeld.current = event.shiftKey;
  }, []);

  const toggle = React.useCallback(
    (id: string, on: boolean) => {
      const range = shiftHeld.current
        ? selectionRange(
            rows.map((row) => row.id),
            anchor.current,
            id,
          )
        : [id];
      shiftHeld.current = false;
      anchor.current = id;
      setSelected((current) => {
        const next = new Set(current);
        for (const rangeId of range) {
          if (on) next.add(rangeId);
          else next.delete(rangeId);
        }
        return next;
      });
    },
    [rows],
  );

  // Duplicate: the add dialog with everything but the date, which is today.
  const duplicateRow = React.useCallback(
    (row: TransactionRow) => {
      openAdd({
        kind: row.kind === "income" || row.kind === "transfer" ? row.kind : "expense",
        amount: minorToInput(row.amountMinor),
        accountId: row.accountId,
        toAccountId: row.toAccountId ?? "",
        categoryId: row.categoryId ?? "",
        subcategoryId: row.subcategoryId ?? "",
        description: row.description ?? "",
        occurredOn: today,
      });
    },
    [openAdd, today],
  );

  // Make recurring: the rule dialog prefilled from the row, on its day of month.
  const { openCreate: openRule } = useRuleDialog();
  const makeRecurring = React.useCallback(
    (row: TransactionRow) => {
      if (row.kind === "adjustment") return;
      openRule({
        kind: row.kind,
        amount: minorToInput(row.amountMinor),
        accountId: row.accountId,
        toAccountId: row.toAccountId ?? "",
        categoryId: row.categoryId ?? "",
        subcategoryId: row.subcategoryId ?? "",
        description: row.description ?? "",
        dayOfMonth: String(Number(row.occurredOn.slice(8))),
        startMonth: startMonthFromTransaction(row.occurredOn, today),
      });
    },
    [openRule, today],
  );

  const removeRow = React.useCallback(
    (row: TransactionRow) => {
      void remove([{ id: row.id, label: rowLabel(row), amountMinor: row.amountMinor }]);
    },
    [remove],
  );

  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const someSelected = selected.size > 0 && !allSelected;

  const columns = React.useMemo(
    () => [
      ...(readOnly
        ? []
        : [
            column.display({
              id: "select",
              header: () => (
                <Checkbox
                  aria-label="Select all loaded transactions"
                  checked={allSelected}
                  indeterminate={someSelected}
                  onCheckedChange={(checked) => setSelected(checked ? new Set(rows.map((row) => row.id)) : new Set())}
                />
              ),
              cell: ({ row }) => (
                <Checkbox
                  onMouseDownCapture={rememberShift}
                  aria-label={`Select ${rowLabel(row.original)}`}
                  checked={selected.has(row.original.id)}
                  onCheckedChange={(checked) => toggle(row.original.id, checked)}
                />
              ),
            }),
          ]),
      column.accessor("occurredOn", {
        id: "date",
        header: "Date",
        cell: ({ row }) => (
          <span className="flex flex-col whitespace-nowrap">
            {formatDayMonth(row.original.occurredOn)}
            {row.original.occurredTime ? (
              <span className="text-xs text-muted-foreground tabular-nums">{formatTimeValue(row.original.occurredTime)}</span>
            ) : null}
          </span>
        ),
      }),
      column.display({
        id: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <RowIcon row={row.original} />
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{rowLabel(row.original)}</span>
              <RowBadges row={row.original} />
            </span>
          </span>
        ),
      }),
      column.display({ id: "category", header: "Category", cell: ({ row }) => categoryLine(row.original) }),
      column.display({ id: "account", header: "Account", cell: ({ row }) => accountLine(row.original) }),
      column.display({
        id: "amount",
        header: () => <span className="block text-right">Amount</span>,
        cell: ({ row }) => <Amount row={row.original} className="block text-right" />,
      }),
      ...(readOnly
        ? []
        : [
            column.display({
              id: "actions",
              header: () => <span className="sr-only">Actions</span>,
              cell: ({ row }) => (
                <RowMenu row={row.original} onEdit={openEdit} onDuplicate={duplicateRow} onRecurring={makeRecurring} onDelete={removeRow} />
              ),
            }),
          ]),
    ],
    [readOnly, allSelected, someSelected, rows, selected, toggle, rememberShift, openEdit, duplicateRow, makeRecurring, removeRow],
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table's hook can't be memoised by the compiler; its results aren't passed to memoised children.
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (row) => row.id });
  const tableRows = table.getRowModel().rows;
  const rowById = new Map(tableRows.map((row) => [row.id, row]));
  const groups = groupByDay(rows);
  const selectedRows = rows.filter((row) => selected.has(row.id));

  function loadMore() {
    if (!cursor) return;
    startLoading(async () => {
      const result = await loadMoreTransactions({ search, cursor });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setRows((current) => {
        const known = new Set(current.map((row) => row.id));
        return [...current, ...result.data.rows.filter((row) => !known.has(row.id))];
      });
      setCursor(result.data.nextCursor);
    });
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-14 text-center">
        <p className="font-medium">{hasFilters ? "No transactions match these filters" : "No transactions here yet"}</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {hasFilters
            ? "Try removing a filter or searching for something else."
            : "Add an expense, income or transfer to start this month's list."}
        </p>
        {hasFilters || readOnly ? null : <Button onClick={() => openAdd()}>Add a transaction</Button>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {selected.size > 0 ? <TransactionsBulkBar rows={selectedRows} onClear={() => setSelected(new Set())} /> : null}

      {/* md and up: the table, in its own scroll area so day headers stick. */}
      <ScrollArea className="hidden rounded-xl border md:block" viewportClassName="max-h-[calc(100svh-24rem)] min-h-64">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-20 bg-background text-left text-xs text-muted-foreground">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b">
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className={cn(
                      "px-3 py-2 font-medium",
                      header.id === "select" && "w-10",
                      header.id === "amount" && "w-32",
                    )}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          {groups.map((group) => (
            <tbody key={group.date}>
              <tr>
                <th
                  colSpan={columns.length}
                  scope="colgroup"
                  className="sticky top-8 z-10 border-y bg-muted/80 px-3 py-1.5 text-left backdrop-blur"
                >
                  <span className="flex items-center justify-between gap-4 text-xs font-semibold">
                    {dayHeading(group.date)}
                    <DaySubtotal group={group} />
                  </span>
                </th>
              </tr>
              {group.items.map((item) => {
                const row = rowById.get(item.id);
                if (!row) return null;
                return (
                  <tr
                    key={row.id}
                    data-state={selected.has(row.id) ? "selected" : undefined}
                    onClick={readOnly ? undefined : () => openEdit(row.original)}
                    className={cn(
                      "border-b last:border-b-0 hover:bg-muted/40 data-[state=selected]:bg-muted/60",
                      !readOnly && "cursor-pointer",
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        onClick={cell.column.id === "select" || cell.column.id === "actions" ? stopRowClick : undefined}
                        className={cn("px-3 py-2 align-middle", cell.column.id === "description" && "max-w-0 min-w-56")}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </ScrollArea>

      {/* Phones: the same rows as cards. */}
      <div className="flex flex-col gap-4 md:hidden">
        {groups.map((group) => (
          <section key={group.date} aria-label={dayHeading(group.date)} className="flex flex-col gap-1.5">
            <h3 className="flex items-center justify-between gap-3 px-1 text-xs font-semibold">
              {dayHeading(group.date)}
              <DaySubtotal group={group} />
            </h3>
            <ul className="flex flex-col overflow-hidden rounded-xl border">
              {group.items.map((row) => (
                <li
                  key={row.id}
                  data-state={selected.has(row.id) ? "selected" : undefined}
                  onClick={readOnly ? undefined : () => openEdit(row)}
                  className={cn(
                    "flex items-center gap-3 border-b px-3 py-2.5 last:border-b-0 data-[state=selected]:bg-muted/60",
                    !readOnly && "cursor-pointer",
                  )}
                >
                  {readOnly ? null : (
                    <span onClick={stopRowClick} className="flex">
                      <Checkbox
                        onMouseDownCapture={rememberShift}
                        aria-label={`Select ${rowLabel(row)}`}
                        checked={selected.has(row.id)}
                        onCheckedChange={(checked) => toggle(row.id, checked)}
                      />
                    </span>
                  )}
                  <RowIcon row={row} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{rowLabel(row)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {row.occurredTime ? `${formatTimeValue(row.occurredTime)} · ` : null}
                      {categoryLine(row)} · {accountLine(row)}
                    </span>
                    <RowBadges row={row} />
                  </span>
                  <Amount row={row} className="text-sm" />
                  {readOnly ? null : (
                    <span onClick={stopRowClick} className="flex">
                      <RowMenu row={row} onEdit={openEdit} onDuplicate={duplicateRow} onRecurring={makeRecurring} onDelete={removeRow} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {cursor ? (
        <Button variant="outline" className="self-center" onClick={loadMore} disabled={loading}>
          {loading ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}

// The row's ⋯ menu: Edit, Duplicate, Make recurring and Delete. Balance
// adjustments can be neither duplicated nor made recurring.
function RowMenu({
  row,
  onEdit,
  onDuplicate,
  onRecurring,
  onDelete,
}: {
  row: TransactionRow;
  onEdit: (row: TransactionRow) => void;
  onDuplicate: (row: TransactionRow) => void;
  onRecurring: (row: TransactionRow) => void;
  onDelete: (row: TransactionRow) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${rowLabel(row)}`}
        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={() => onEdit(row)}>
          <Pencil />
          Edit
        </DropdownMenuItem>
        {row.kind === "adjustment" ? null : (
          <DropdownMenuItem onClick={() => onDuplicate(row)}>
            <Copy />
            Duplicate
          </DropdownMenuItem>
        )}
        {row.kind === "adjustment" ? null : (
          <DropdownMenuItem onClick={() => onRecurring(row)}>
            <Repeat />
            Make recurring
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onClick={() => onDelete(row)}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
