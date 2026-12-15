"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, ChevronDown, History, Search, X } from "lucide-react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TRANSACTION_KIND_LABELS, TRANSACTION_KIND_VALUES, type TransactionKind } from "@/lib/finance/constants";
import { buildFinanceHref } from "@/lib/finance/month";
import { formatDayMonth } from "@/lib/finance/month";
import {
  ALL_TIME_RANGE,
  FILTER_PARAMS,
  hasActiveFilters,
  joinParam,
  MAX_SEARCH_LENGTH,
  type TransactionFilters as Filters,
} from "@/lib/finance/transaction-filters";
import type { FormAccount, FormCategory } from "@/lib/finance/transaction-form";
import { cn } from "@/lib/utils";

type Patch = Record<string, string | null>;

const SEARCH_DEBOUNCE_MS = 300;

// The Transactions page's filter bar (spec 5 FT-TXN-04). Every filter lives in
// the URL: kind chips, account and category multi-selects, search and a
// custom range that replaces the month. Discrete changes push a history entry
// so Back and forward step through them; typing in the search replaces it.
export function TransactionFilters({
  filters,
  accounts,
  categories,
}: {
  filters: Filters;
  accounts: FormAccount[];
  categories: FormCategory[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { today } = useFinanceShell();
  const [, startTransition] = React.useTransition();

  const navigate = React.useCallback(
    (patch: Patch, mode: "push" | "replace" = "push") => {
      const href = buildFinanceHref(pathname, searchParams, patch, today);
      startTransition(() => (mode === "push" ? router.push(href, { scroll: false }) : router.replace(href, { scroll: false })));
    },
    [pathname, router, searchParams, today],
  );

  // The search box keeps its own text while typing and writes the URL after a pause.
  const [query, setQuery] = React.useState(filters.q);
  // The last text this box wrote to the URL, so only a change from elsewhere
  // (Back / forward, "Clear filters") overwrites what is being typed.
  const written = React.useRef(filters.q);
  React.useEffect(() => {
    if (filters.q === written.current) return;
    written.current = filters.q;
    setQuery(filters.q);
  }, [filters.q]);
  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === written.current) return;
    const timer = window.setTimeout(() => {
      written.current = trimmed;
      navigate({ q: trimmed === "" ? null : trimmed }, "replace");
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, navigate]);

  const toggleKind = (kind: TransactionKind) =>
    navigate({
      kind: joinParam(filters.kinds.includes(kind) ? filters.kinds.filter((k) => k !== kind) : [...filters.kinds, kind]),
    });

  const clearAll = () => navigate(Object.fromEntries(FILTER_PARAMS.map((key) => [key, null])));

  const topCategories = categories.filter((category) => category.parentId === null && !category.archived);
  const categoryOptions = (["expense", "income"] as const).flatMap((kind) =>
    topCategories
      .filter((category) => category.kind === kind)
      .map((category) => ({
        value: category.id,
        label: `${category.icon ?? ""} ${category.name}`.trim(),
        group: kind === "expense" ? "Expense" : "Income",
      })),
  );

  return (
    <div className="flex flex-col gap-3" role="search" aria-label="Filter transactions">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search descriptions"
            placeholder="Search descriptions"
            value={query}
            maxLength={MAX_SEARCH_LENGTH}
            onChange={(event) => setQuery(event.target.value)}
            className="h-9 pl-8"
          />
        </div>

        <MultiSelect
          label="Accounts"
          options={accounts.map((account) => ({ value: account.id, label: account.archived ? `${account.name} (archived)` : account.name }))}
          selected={filters.accountIds}
          onChange={(ids) => navigate({ account: joinParam(ids) })}
        />
        <MultiSelect
          label="Categories"
          options={categoryOptions}
          selected={filters.categoryIds}
          onChange={(ids) => navigate({ category: joinParam(ids) })}
        />
        <RangeFilter
          filters={filters}
          today={today}
          onApply={(from, to) => navigate({ from, to, range: null })}
          onClear={() => navigate({ from: null, to: null })}
        />
        <Button
          variant={filters.isAllTime ? "secondary" : "outline"}
          size="lg"
          className="gap-1.5"
          aria-pressed={filters.isAllTime}
          onClick={() => navigate(filters.isAllTime ? { range: null } : { range: ALL_TIME_RANGE, from: null, to: null })}
        >
          <History />
          All time
        </Button>

        {hasActiveFilters(filters) || filters.isCustomRange || filters.isAllTime ? (
          <Button variant="ghost" size="sm" onClick={clearAll}>
            <X />
            Clear filters
          </Button>
        ) : null}
      </div>

      <div role="group" aria-label="Kind" className="flex flex-wrap gap-1.5">
        <KindChip selected={filters.kinds.length === 0} onClick={() => navigate({ kind: null })}>
          All
        </KindChip>
        {TRANSACTION_KIND_VALUES.map((kind) => (
          <KindChip key={kind} selected={filters.kinds.includes(kind)} onClick={() => toggleKind(kind)}>
            {TRANSACTION_KIND_LABELS[kind]}
          </KindChip>
        ))}
      </div>
    </div>
  );
}

function KindChip({ selected, ...props }: React.ComponentProps<"button"> & { selected: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "rounded-full border px-3 py-1 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        selected ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-accent hover:text-accent-foreground",
      )}
      {...props}
    />
  );
}

function MultiSelect({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: { value: string; label: string; group?: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const groups = [...new Set(options.map((option) => option.group ?? ""))];
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button variant="outline" size="lg" className="gap-1.5">
            {label}
            {selected.length > 0 ? (
              <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{selected.length}</span>
            ) : null}
            <ChevronDown className="size-4 text-muted-foreground" />
          </Button>
        }
      />
      <PopoverContent align="start" className="w-64 p-1">
        {options.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">Nothing to filter by yet.</p>
        ) : (
          <ScrollArea viewportClassName="max-h-72">
            {groups.map((group) => (
              <div key={group} role="group" aria-label={group || label}>
                {group ? <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{group}</p> : null}
                {options
                  .filter((option) => (option.group ?? "") === group)
                  .map((option) => (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                    >
                      <Checkbox
                        checked={selected.includes(option.value)}
                        onCheckedChange={(checked) =>
                          onChange(checked ? [...selected, option.value] : selected.filter((id) => id !== option.value))
                        }
                      />
                      <span className="truncate">{option.label}</span>
                    </label>
                  ))}
              </div>
            ))}
          </ScrollArea>
        )}
        {selected.length > 0 ? (
          <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => onChange([])}>
            Clear {label.toLowerCase()}
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function RangeFilter({
  filters,
  today,
  onApply,
  onClear,
}: {
  filters: Filters;
  today: string;
  onApply: (from: string, to: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [from, setFrom] = React.useState(filters.from);
  const [to, setTo] = React.useState(filters.to > today ? today : filters.to);
  const valid = from !== "" && to !== "" && from <= to;

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setFrom(filters.from);
          setTo(filters.to > today ? today : filters.to);
        }
      }}
    >
      <PopoverTrigger
        render={
          <Button variant={filters.isCustomRange ? "secondary" : "outline"} size="lg" className="gap-1.5">
            <CalendarRange />
            {filters.isCustomRange ? `${formatDayMonth(filters.from)} – ${formatDayMonth(filters.to)}` : "Custom range"}
          </Button>
        }
      />
      <PopoverContent align="start" className="w-72 gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">From</span>
          <DatePicker name="from" value={from} onValueChange={setFrom} max={today} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">To</span>
          <DatePicker name="to" value={to} onValueChange={setTo} max={today} />
        </div>
        {!valid && from !== "" && to !== "" ? <p className="text-sm text-destructive">The start can&apos;t be after the end.</p> : null}
        <div className="flex justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={!filters.isCustomRange}
            onClick={() => {
              onClear();
              setOpen(false);
            }}
          >
            Back to month
          </Button>
          <Button
            size="sm"
            disabled={!valid}
            onClick={() => {
              onApply(from, to);
              setOpen(false);
            }}
          >
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
