"use client";

import * as React from "react";
import { History, Loader2, Plus, RotateCw, Search, X, Zap } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { FOOD_CATEGORY_LABELS, type FoodCategory } from "@/lib/health/constants";
import { kcalPer100, servingHint } from "@/lib/health/food-format";
import { FOOD_SEARCH_LIMITS, type FoodSearchResult } from "@/lib/health/food-ranking";
import { cn } from "@/lib/utils";

// Autocomplete for picking a catalog food (spec 4 HT-FOOD-06). A WAI-ARIA
// combobox: focus stays in the input and aria-activedescendant points at the
// highlighted option. Arrow keys, Home/End, Enter and Escape work while the
// list is open.
//
// Searching hits GET /api/health/foods/search 250 ms after the last
// keystroke; a newer keystroke aborts the request in flight. With an empty
// input it lists `recentFoods`.

const DEBOUNCE_MS = 250;

type Status = "idle" | "loading" | "done" | "error";

type Option =
  | { kind: "food"; id: string; food: FoodSearchResult }
  | { kind: "quick"; id: string }
  | { kind: "create"; id: string };

type Group = { key: string; label: string; options: Option[] };

export function FoodSearchCombobox({
  value,
  onSelect,
  recentFoods = [],
  onCreateCustom,
  onQuickAdd,
  id: idProp,
  placeholder = "Search foods: roti, dal, chai…",
  autoFocus,
  className,
  "aria-invalid": ariaInvalid,
}: {
  value: FoodSearchResult | null;
  // Called with the picked food, or null when the user edits the text away
  // from the current selection.
  onSelect: (food: FoodSearchResult | null) => void;
  recentFoods?: FoodSearchResult[];
  // Shows a "create a custom food" row; receives the current query.
  onCreateCustom?: (query: string) => void;
  // Shows a "quick add" row: log it from typed-in values without creating it.
  onQuickAdd?: (query: string) => void;
  id?: string;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
}) {
  const generatedId = React.useId();
  const inputId = idProp ?? `${generatedId}-input`;
  const listId = `${generatedId}-list`;
  const optionId = (index: number) => `${generatedId}-option-${index}`;

  const [query, setQuery] = React.useState(value?.name ?? "");
  const [open, setOpen] = React.useState(false);
  const [results, setResults] = React.useState<FoodSearchResult[]>([]);
  const [status, setStatus] = React.useState<Status>("idle");
  const [errorMessage, setErrorMessage] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [attempt, setAttempt] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Follow a selection made from outside (e.g. a newly created custom food).
  const [syncedValueId, setSyncedValueId] = React.useState(value?.id ?? null);
  if ((value?.id ?? null) !== syncedValueId) {
    setSyncedValueId(value?.id ?? null);
    if (value) setQuery(value.name);
  }

  const trimmed = query.trim();
  const searching = trimmed.length >= FOOD_SEARCH_LIMITS.minQueryLength && trimmed !== value?.name;

  // Debounced fetch with abort. Runs only while the list is open.
  React.useEffect(() => {
    if (!open || !searching) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const response = await fetch(`/api/health/foods/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "Search failed.");
        }
        setResults((await response.json()) as FoodSearchResult[]);
        setStatus("done");
        setActiveIndex(-1);
      } catch (error) {
        if (controller.signal.aborted) return;
        setErrorMessage(error instanceof Error && error.message ? error.message : "Search failed.");
        setStatus("error");
      }
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, searching, trimmed, attempt]);

  const groups = React.useMemo<Group[]>(() => {
    if (!searching) {
      if (trimmed.length > 0 || recentFoods.length === 0) return [];
      return [
        {
          key: "recent",
          label: "Recent",
          options: recentFoods.map((food) => ({ kind: "food", id: food.id, food })),
        },
      ];
    }
    const out: Group[] = [];
    if (status === "done") {
      // Category groups in the order their best match appears.
      const byCategory = new Map<FoodCategory, Group>();
      for (const food of results) {
        let group = byCategory.get(food.category);
        if (!group) {
          group = { key: food.category, label: FOOD_CATEGORY_LABELS[food.category] ?? "Other", options: [] };
          byCategory.set(food.category, group);
          out.push(group);
        }
        group.options.push({ kind: "food", id: food.id, food });
      }
    }
    if (status === "done" || status === "error") {
      const options: Option[] = [];
      if (onQuickAdd) options.push({ kind: "quick", id: "quick" });
      if (onCreateCustom) options.push({ kind: "create", id: "create" });
      if (options.length > 0) out.push({ key: "create", label: "", options });
    }
    return out;
  }, [searching, trimmed, recentFoods, status, results, onCreateCustom, onQuickAdd]);

  const options = React.useMemo(() => groups.flatMap((group) => group.options), [groups]);
  const showList = open && (groups.length > 0 || (searching && status !== "idle"));

  // Keep the highlighted option visible.
  React.useEffect(() => {
    if (activeIndex < 0) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
    // optionId is stable for the component's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  function choose(option: Option) {
    if (option.kind === "quick") {
      setOpen(false);
      onQuickAdd?.(trimmed);
      return;
    }
    if (option.kind === "create") {
      setOpen(false);
      onCreateCustom?.(trimmed);
      return;
    }
    setQuery(option.food.name);
    setSyncedValueId(option.food.id);
    setOpen(false);
    setActiveIndex(-1);
    onSelect(option.food);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const last = options.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) setOpen(true);
        else setActiveIndex((index) => (index >= last ? 0 : index + 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!open) setOpen(true);
        else setActiveIndex((index) => (index <= 0 ? last : index - 1));
        break;
      case "Home":
        if (showList && options.length > 0) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      case "End":
        if (showList && options.length > 0) {
          event.preventDefault();
          setActiveIndex(last);
        }
        break;
      case "Enter":
        if (showList && activeIndex >= 0 && options[activeIndex]) {
          event.preventDefault();
          choose(options[activeIndex]);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          setOpen(false);
          setActiveIndex(-1);
        }
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  }

  let optionIndex = -1;

  return (
    <div className={cn("relative", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          autoFocus={autoFocus}
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-invalid={ariaInvalid}
          placeholder={placeholder}
          maxLength={FOOD_SEARCH_LIMITS.maxQueryLength}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
            // Pending until the debounced request answers, so the previous
            // query's "no matches" can't flash.
            if (event.target.value.trim().length >= FOOD_SEARCH_LIMITS.minQueryLength) setStatus("loading");
            if (value && event.target.value !== value.name) onSelect(null);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="h-9 pr-16 pl-8"
        />
        <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
          {status === "loading" && searching ? (
            <Loader2 aria-hidden className="size-4 animate-spin text-muted-foreground" />
          ) : null}
          {query ? (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Clear search"
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery("");
                setResults([]);
                setStatus("idle");
                setOpen(true);
                if (value) onSelect(null);
                inputRef.current?.focus();
              }}
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {showList && status === "done" ? `${results.length} ${results.length === 1 ? "food" : "foods"} found` : ""}
      </p>

      {showList ? (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Foods"
          // Keep focus in the input while clicking an option.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute top-full right-0 left-0 z-50 mt-1 max-h-80 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {searching && status === "loading" && results.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">Searching…</p>
          ) : null}
          {searching && status === "error" ? (
            <div className="flex items-center justify-between gap-2 px-2 py-2 text-sm">
              <span className="text-destructive">{errorMessage}</span>
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:bg-muted"
                onClick={() => setAttempt((count) => count + 1)}
              >
                <RotateCw className="size-3.5" />
                Retry
              </button>
            </div>
          ) : null}
          {searching && status === "done" && results.length === 0 ? (
            <p className="px-2 pt-2 pb-1 text-sm text-muted-foreground">No foods match “{trimmed}”.</p>
          ) : null}

          {groups.map((group) => (
            <div key={group.key} role="group" aria-labelledby={group.label ? `${generatedId}-${group.key}` : undefined}>
              {group.label ? (
                <p
                  id={`${generatedId}-${group.key}`}
                  className="flex items-center gap-1.5 px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                >
                  {group.key === "recent" ? <History className="size-3" /> : null}
                  {group.label}
                </p>
              ) : (
                <div className="my-1 border-t" />
              )}
              {group.options.map((option) => {
                optionIndex += 1;
                const index = optionIndex;
                const active = index === activeIndex;
                return (
                  <div
                    key={`${group.key}-${option.id}`}
                    id={optionId(index)}
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(option)}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm",
                      active && "bg-accent text-accent-foreground",
                    )}
                  >
                    {option.kind === "food" ? (
                      <FoodOptionContent food={option.food} />
                    ) : option.kind === "quick" ? (
                      <span className="flex min-w-0 items-center gap-2 font-medium">
                        <Zap className="size-4 shrink-0" />
                        <span className="truncate">Quick add “{trimmed}” with its calories</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 font-medium">
                        <Plus className="size-4" />
                        {results.length === 0 && !onQuickAdd ? "No matches — create a custom food" : `Create a custom food “${trimmed}”`}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function lastUsedHint(food: FoodSearchResult): string | null {
  if (!food.lastUsed) return null;
  const { quantity, unit } = food.lastUsed;
  const unitLabel = unit === "piece" ? (quantity === 1 ? "piece" : "pieces") : unit;
  return `Last: ${quantity} ${unitLabel}`;
}

function FoodOptionContent({ food }: { food: FoodSearchResult }) {
  // A recent food shows the amount last logged, which the composer prefills.
  const hint = lastUsedHint(food) ?? servingHint(food);
  return (
    <>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-medium">
            {food.name}
            {food.brand ? <span className="font-normal text-muted-foreground"> · {food.brand}</span> : null}
          </span>
          {food.isCustom ? (
            <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
              Yours
            </Badge>
          ) : null}
        </span>
        {hint ? <span className="block truncate text-xs text-muted-foreground">{hint}</span> : null}
      </span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{kcalPer100(food.calories, food.baseUnit)}</span>
    </>
  );
}
