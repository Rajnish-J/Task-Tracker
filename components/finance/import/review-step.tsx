"use client";

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { RowStatus } from "@/lib/finance/import/plan";
import type { ImportPreview, MonthCheck, PreviewRow } from "@/lib/finance/import/preview-types";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { cn } from "@/lib/utils";

// Step 4 of the import wizard (spec 12 FT-IMPORT-07): what will happen, the
// per-month cross-check, and every row with its include toggle.

type Filter = "all" | RowStatus;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "checkpoint", label: "Checkpoint" },
  { value: "possible_duplicate", label: "Possible duplicate" },
  { value: "already_imported", label: "Already imported" },
  { value: "error", label: "Error" },
];

const PAGE = 200;

function outcomeText(row: PreviewRow): string {
  const c = row.checkpoint;
  if (!c) return row.included ? "" : "Not included";
  if (c.outcome === "opening") return `Opening balance ${formatMoney(c.recordedMinor)}`;
  if (c.outcome === "matches") return "Matches";
  return `Adjustment ${formatMoney(c.differenceMinor, { sign: true })} (recorded ${formatMoney(c.recordedMinor)}, computed ${formatMoney(c.computedMinor ?? 0)})`;
}

export function ReviewStep({
  preview,
  onInclude,
  onAsIncome,
  asIncome,
}: {
  preview: ImportPreview;
  onInclude: (key: string, included: boolean) => void;
  onAsIncome: (key: string, asIncome: boolean) => void;
  asIncome: ReadonlySet<string>;
}) {
  const { counts } = preview;
  const [filter, setFilter] = React.useState<Filter>("all");
  const [shown, setShown] = React.useState(PAGE);

  // Rows treated as income stay in "New" but remember their checkpoint look.
  const rows = preview.rows.filter((row) => (filter === "all" ? true : row.status === filter));
  const countOf = (value: Filter) => (value === "all" ? preview.rows.length : preview.rows.filter((r) => r.status === value).length);

  return (
    <div className="space-y-5">
      <p className="rounded-lg border bg-muted/40 p-3 text-sm" role="status">
        <strong>{counts.newRows}</strong> new · <strong>{counts.checkpoints}</strong> checkpoints →{" "}
        {counts.openings} opening, {counts.adjustments} adjustments, {counts.matches} matches ·{" "}
        {counts.alreadyImported + counts.possibleDuplicates} duplicates · {counts.errors} errors
      </p>

      <MonthTable months={preview.months} hasSummary={preview.hasSummary} />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter rows">
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            type="button"
            size="sm"
            variant={filter === f.value ? "default" : "outline"}
            aria-pressed={filter === f.value}
            onClick={() => {
              setFilter(f.value);
              setShown(PAGE);
            }}
          >
            {f.label} ({countOf(f.value)})
          </Button>
        ))}
      </div>

      {filter === "already_imported" ? (
        <p className="text-sm text-muted-foreground">
          These {countOf("already_imported")} rows are already in your ledger and will be skipped.
        </p>
      ) : null}

      <ScrollArea className="max-h-[50vh] rounded-lg border" viewportClassName="max-h-[50vh]">
        <ul className="divide-y">
          {rows.slice(0, shown).map((row) => (
            <ReviewRow key={row.key} row={row} asIncome={asIncome.has(row.key)} onInclude={onInclude} onAsIncome={onAsIncome} />
          ))}
          {rows.length === 0 ? <li className="p-4 text-sm text-muted-foreground">No rows.</li> : null}
        </ul>
        {rows.length > shown ? (
          <div className="border-t p-3 text-center">
            <Button type="button" variant="outline" size="sm" onClick={() => setShown((n) => n + PAGE)}>
              Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
            </Button>
          </div>
        ) : null}
      </ScrollArea>

      {preview.errors.length > 0 ? (
        <section aria-labelledby="import-errors">
          <h3 id="import-errors" className="mb-2 font-semibold text-destructive">
            {preview.errors.length} rows with errors (skipped)
          </h3>
          <ScrollArea className="max-h-40 rounded-lg border" viewportClassName="max-h-40">
            <ul className="divide-y text-sm">
              {preview.errors.map((error) => (
                <li key={`${error.sheet}!${error.rowNumber}`} className="flex gap-3 p-2">
                  <code className="shrink-0 text-muted-foreground">
                    {error.sheet}!{error.rowNumber}
                  </code>
                  <span>{error.message}</span>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </section>
      ) : null}
    </div>
  );
}

function ReviewRow({
  row,
  asIncome,
  onInclude,
  onAsIncome,
}: {
  row: PreviewRow;
  asIncome: boolean;
  onInclude: (key: string, included: boolean) => void;
  onAsIncome: (key: string, asIncome: boolean) => void;
}) {
  const toggleable = row.status === "new" || row.status === "possible_duplicate" || row.status === "checkpoint";
  const likeCheckpoint = row.status === "checkpoint" || asIncome;
  return (
    <li className={cn("flex items-start gap-3 p-3 text-sm", !row.included && "opacity-60")}>
      <Checkbox
        checked={row.included}
        disabled={!toggleable}
        aria-label={`Include ${row.sheet} row ${row.rowNumber}`}
        onCheckedChange={(checked) => onInclude(row.key, checked === true)}
        className="mt-1"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {row.description || row.category || "(no description)"}
          <span className="ml-2 text-muted-foreground">
            {row.date} · {row.kind === "transfer" ? `${row.account} → ${row.toAccount}` : `${row.category}${row.subcategory ? ` › ${row.subcategory}` : ""}`}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          <code>
            {row.sheet}!{row.rowNumber}
          </code>
          {row.status === "checkpoint" ? ` · ${outcomeText(row)}` : ""}
          {row.message ? ` · ${row.message}` : ""}
          {row.match ? ` · Looks like ${row.match.description || "a transaction"} on ${row.match.date} (${formatMoney(row.match.amountMinor)})` : ""}
        </p>
        {likeCheckpoint ? (
          <button
            type="button"
            className="mt-1 text-xs text-primary underline underline-offset-2"
            onClick={() => onAsIncome(row.key, !asIncome)}
          >
            {asIncome ? "Treat as a balance check again" : "Treat as normal income instead"}
          </button>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={cn("tabular-nums", row.kind === "income" && "text-emerald-600 dark:text-emerald-400")}>
          {row.kind === "expense" ? "−" : row.kind === "income" ? "+" : ""}
          {formatMoney(row.amountMinor)}
        </span>
        <StatusBadge status={row.status} />
      </div>
    </li>
  );
}

function StatusBadge({ status }: { status: RowStatus }) {
  const label: Record<RowStatus, string> = {
    new: "New",
    checkpoint: "Checkpoint",
    possible_duplicate: "Possible duplicate",
    already_imported: "Already imported",
    error: "Error",
    blocked: "Not mapped",
  };
  return <Badge variant={status === "error" || status === "blocked" ? "destructive" : "secondary"}>{label[status]}</Badge>;
}

function MonthTable({ months, hasSummary }: { months: readonly MonthCheck[]; hasSummary: boolean }) {
  if (months.length === 0) return null;
  return (
    <section aria-labelledby="import-months">
      <h3 id="import-months" className="mb-2 font-semibold">
        Per month
      </h3>
      <ScrollArea className="max-h-64 rounded-lg border" viewportClassName="max-h-64">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground">
            <tr>
              <th className="p-2 font-medium">Month</th>
              <th className="p-2 text-right font-medium">New income</th>
              <th className="p-2 text-right font-medium">New spend</th>
              {hasSummary ? <th className="p-2 font-medium">Summary sheet</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y">
            {months.map((m) => (
              <tr key={m.month}>
                <td className="p-2">{formatMonth(m.month as MonthKey)}</td>
                <td className="p-2 text-right tabular-nums">{formatMoney(m.incomeMinor)}</td>
                <td className="p-2 text-right tabular-nums">{formatMoney(m.spentMinor)}</td>
                {hasSummary ? (
                  <td className="p-2">
                    {m.matchesSummary === null ? (
                      <span className="text-muted-foreground">No summary</span>
                    ) : m.matchesSummary ? (
                      <Badge variant="secondary">Matches</Badge>
                    ) : (
                      <Badge variant="destructive">
                        Differs: {formatMoney(m.summaryIncomeMinor ?? 0)} / {formatMoney(m.summaryExpenseMinor ?? 0)}
                      </Badge>
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </section>
  );
}
