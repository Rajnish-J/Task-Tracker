"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";

import { formatMoney } from "@/lib/finance/money";
import type { BreakdownRow, CategoryBreakdown as Breakdown, CategoryKind } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// Category breakdown (spec 10 FT-REPORT-04): horizontal bars of spend (or
// income) per category over the range, with share and amount. A category with
// subcategories expands to list them. The bars are plain markup, so the list
// reads as text to a screen reader; no separate table is needed.

const BAR = {
  expense: "bg-[#c96a12] dark:bg-[#d9791f]",
  income: "bg-[#2a6fdb] dark:bg-[#5b9cf5]",
} as const;

function percent(share: number): string {
  if (share > 0 && share < 0.005) return "<1%";
  return `${Math.round(share * 100)}%`;
}

function Row({ row, kind, max }: { row: BreakdownRow; kind: CategoryKind; max: number }) {
  const [open, setOpen] = React.useState(false);
  const expandable = row.children.length > 0;
  const width = max > 0 ? Math.max(2, (row.totalMinor / max) * 100) : 0;
  const panelId = React.useId();

  const header = (
    <>
      <span className="flex min-w-0 items-center gap-2">
        {expandable ? (
          <ChevronRight aria-hidden className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")} />
        ) : (
          <span aria-hidden className="size-4 shrink-0" />
        )}
        {row.icon ? <span aria-hidden>{row.icon}</span> : null}
        <span className="truncate font-medium">{row.name}</span>
        {row.archived ? (
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">archived</span>
        ) : null}
        {row.otherCount ? (
          <span className="shrink-0 text-xs text-muted-foreground">({row.otherCount})</span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
        <span className="text-xs text-muted-foreground">{percent(row.share)}</span>
        <span className="font-medium">{formatMoney(row.totalMinor)}</span>
      </span>
    </>
  );

  return (
    <li className="py-1.5">
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-center justify-between gap-3 rounded text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {header}
        </button>
      ) : (
        <div className="flex items-center justify-between gap-3 text-sm">{header}</div>
      )}
      <div aria-hidden className="mt-1.5 ml-6 h-2 rounded-full bg-muted">
        <div className={cn("h-2 rounded-full", row.otherCount ? "bg-muted-foreground/50" : BAR[kind])} style={{ width: `${width}%` }} />
      </div>
      {expandable && open ? (
        <ul id={panelId} className="mt-2 ml-6 space-y-1 border-l pl-3 text-xs">
          {row.children.map((child) => (
            <li key={child.id ?? "none"} className="flex justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                <span className="truncate">{child.name}</span>
                {child.archived ? <span className="rounded bg-muted px-1 text-[10px]">archived</span> : null}
              </span>
              <span className="tabular-nums">
                {formatMoney(child.totalMinor)}{" "}
                <span className="text-muted-foreground">
                  ({percent(row.totalMinor > 0 ? child.totalMinor / row.totalMinor : 0)})
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function CategoryBreakdown({ breakdown, kind }: { breakdown: Breakdown; kind: CategoryKind }) {
  if (breakdown.rows.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No {kind === "expense" ? "spending" : "income"} in this range.
      </p>
    );
  }
  const max = Math.max(...breakdown.rows.map((row) => row.totalMinor));
  return (
    <div>
      <p className="mb-1 text-sm text-muted-foreground">
        Total {kind === "expense" ? "spent" : "income"}{" "}
        <span className="font-medium text-foreground tabular-nums">{formatMoney(breakdown.totalMinor)}</span>
      </p>
      <ul className="divide-y">
        {breakdown.rows.map((row) => (
          <Row key={row.id ?? row.name} row={row} kind={kind} max={max} />
        ))}
      </ul>
    </div>
  );
}
