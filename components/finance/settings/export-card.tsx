"use client";

import * as React from "react";
import { Download } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addMonths, compareMonths, currentMonth, isMonthKey, type MonthKey } from "@/lib/finance/month";
import { cn } from "@/lib/utils";

export type ExportAccount = { id: string; name: string; archived: boolean };

type Format = "xlsx" | "csv";

type Preset = "month" | "3m" | "year" | "all" | "custom";

const FORMAT_ITEMS: { value: Format; label: string }[] = [
  { value: "xlsx", label: "Excel (.xlsx)" },
  { value: "csv", label: "CSV (.csv)" },
];

const PRESET_ITEMS: { value: Preset; label: string }[] = [
  { value: "all", label: "All history" },
  { value: "month", label: "This month" },
  { value: "3m", label: "Last 3 months" },
  { value: "year", label: "This year" },
  { value: "custom", label: "Custom months…" },
];

function presetRange(preset: Exclude<Preset, "custom">, now: MonthKey, start: MonthKey | null): { from: MonthKey; to: MonthKey } {
  switch (preset) {
    case "month":
      return { from: now, to: now };
    case "3m":
      return { from: addMonths(now, -2), to: now };
    case "year":
      return { from: `${now.slice(0, 4)}-01` as MonthKey, to: now };
    case "all":
      return { from: start ?? now, to: now };
  }
}

// Download your data as Excel or CSV (spec 11 FT-SET-05 / FT-SET-06): a range and, optionally,
// some of your accounts. It is a plain link to the export route, so the browser
// handles the download.
export function ExportCard({
  today,
  start,
  accounts,
}: {
  today: string;
  // The first month of history, or null before there is any.
  start: MonthKey | null;
  accounts: ExportAccount[];
}) {
  const now = currentMonth(today);
  const [preset, setPreset] = React.useState<Preset>("all");
  const [customFrom, setCustomFrom] = React.useState<string>(start ?? now);
  const [customTo, setCustomTo] = React.useState<string>(now);
  const [format, setFormat] = React.useState<Format>("xlsx");
  const [chosen, setChosen] = React.useState<ReadonlySet<string>>(new Set());

  const range =
    preset === "custom"
      ? isMonthKey(customFrom) && isMonthKey(customTo)
        ? { from: customFrom, to: customTo }
        : null
      : presetRange(preset, now, start);
  const invalid = range === null || compareMonths(range.from, range.to) > 0;

  let href: string | null = null;
  if (!invalid && range) {
    const params = new URLSearchParams({ format, from: range.from, to: range.to });
    for (const id of chosen) params.append("account", id);
    href = `/finance/settings/export?${params.toString()}`;
  }

  function toggleAccount(id: string, on: boolean) {
    setChosen((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Export</CardTitle>
        <CardDescription>
          Excel gives a Summary, one sheet per month and a flat list of every transaction. CSV is one flat table for
          other tools.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-48 space-y-1.5">
            <span id="export-range-label" className="text-sm font-medium">
              Months
            </span>
            <Select items={PRESET_ITEMS} value={preset} onValueChange={(next) => setPreset((next as Preset) ?? "all")}>
              <SelectTrigger aria-labelledby="export-range-label" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRESET_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-36 space-y-1.5">
            <span id="export-format-label" className="text-sm font-medium">
              Format
            </span>
            <Select items={FORMAT_ITEMS} value={format} onValueChange={(next) => setFormat((next as Format) ?? "xlsx")}>
              <SelectTrigger aria-labelledby="export-format-label" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FORMAT_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {preset === "custom" ? (
            <>
              <label className="space-y-1.5 text-sm font-medium">
                From
                <Input type="month" value={customFrom} max={now} onChange={(event) => setCustomFrom(event.target.value)} className="w-40" />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                To
                <Input type="month" value={customTo} max={now} onChange={(event) => setCustomTo(event.target.value)} className="w-40" />
              </label>
            </>
          ) : range ? (
            <p className="pb-2 text-sm text-muted-foreground">
              {range.from === range.to ? range.from : `${range.from} to ${range.to}`}
            </p>
          ) : null}
        </div>

        {accounts.length > 1 ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              Accounts <span className="font-normal text-muted-foreground">(none ticked = all)</span>
            </legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {accounts.map((account) => (
                <label key={account.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={chosen.has(account.id)} onCheckedChange={(next) => toggleAccount(account.id, next === true)} />
                  {account.name}
                  {account.archived ? <span className="text-xs text-muted-foreground">(archived)</span> : null}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        {invalid ? <p className="text-sm text-destructive">Choose a start month that isn&apos;t after the end month.</p> : null}
        <a
          href={href ?? undefined}
          download
          aria-disabled={href === null}
          className={cn(buttonVariants(), href === null && "pointer-events-none opacity-50")}
        >
          <Download className="size-4" /> Download {format === "csv" ? "CSV" : "Excel"}
        </a>
      </CardContent>
    </Card>
  );
}
