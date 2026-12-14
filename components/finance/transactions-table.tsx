"use client";

import * as React from "react";
import { createColumnHelper, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { X } from "lucide-react";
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
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth } from "@/lib/finance/month";
import { groupByDay, type DayGroup } from "@/lib/finance/transaction-filters";
import type { TransactionRow } from "@/lib/finance/transaction-queries";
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

// The Transactions list (spec 5 FT-TXN-04): a react-table on md and up and a
// card list on phones, both grouped by day with a daily subtotal. State is
// keyed by the filters in the URL, so changing a filter starts a fresh list.
// "Load more" fetches the next 100 rows with the cursor.
export function TransactionsTable({
  initialRows,
  initialCursor,
  search,
  hasFilters,
}: {
  initialRows: TransactionRow[];
  initialCursor: string | null;
  // The page's query string, sent with the cursor so the server re-parses the same filters.
  search: string;
  hasFilters: boolean;
}) {
  const { openAdd } = useTransactionDialog();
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

  const toggle = React.useCallback((id: string, on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const someSelected = selected.size > 0 && !allSelected;

  const columns = React.useMemo(
    () => [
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
            aria-label={`Select ${rowLabel(row.original)}`}
            checked={selected.has(row.original.id)}
            onCheckedChange={(checked) => toggle(row.original.id, checked)}
          />
        ),
      }),
      column.accessor("occurredOn", { id: "date", header: "Date", cell: (info) => formatDayMonth(info.getValue()) }),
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
    ],
    [allSelected, someSelected, rows, selected, toggle],
  );

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table's hook can't be memoised by the compiler; its results aren't passed to memoised children.
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: (row) => row.id });
  const tableRows = table.getRowModel().rows;
  const rowById = new Map(tableRows.map((row) => [row.id, row]));
  const groups = groupByDay(rows);
  const selectedRows = rows.filter((row) => selected.has(row.id));
  const selectedTotal = selectedRows.reduce((sum, row) => sum + Math.abs(row.amountMinor), 0);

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
        {hasFilters ? null : <Button onClick={() => openAdd()}>Add a transaction</Button>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {selected.size > 0 ? (
        <div
          role="region"
          aria-label="Selection"
          className="sticky top-0 z-20 flex items-center gap-3 rounded-lg border bg-popover px-3 py-2 text-sm shadow-sm"
        >
          <span className="font-medium">
            {selected.size} selected · {formatMoney(selectedTotal)}
          </span>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelected(new Set())}>
            <X />
            Clear
          </Button>
        </div>
      ) : null}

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
                    className={cn("px-3 py-2 font-medium", header.id === "select" && "w-10", header.id === "amount" && "w-32")}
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
                    className="border-b last:border-b-0 hover:bg-muted/40 data-[state=selected]:bg-muted/60"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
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
                  className="flex items-center gap-3 border-b px-3 py-2.5 last:border-b-0 data-[state=selected]:bg-muted/60"
                >
                  <Checkbox
                    aria-label={`Select ${rowLabel(row)}`}
                    checked={selected.has(row.id)}
                    onCheckedChange={(checked) => toggle(row.id, checked)}
                  />
                  <RowIcon row={row} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{rowLabel(row)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {categoryLine(row)} · {accountLine(row)}
                    </span>
                    <RowBadges row={row} />
                  </span>
                  <Amount row={row} className="text-sm" />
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
