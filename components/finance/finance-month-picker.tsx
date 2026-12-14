"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useFinanceMonth } from "@/components/finance/use-finance-nav-href";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  addMonths,
  buildFinanceHref,
  compareMonths,
  currentMonth,
  FINANCE_MIN_YEAR,
  FINANCE_MONTH_PARAM,
  formatMonth,
  monthName,
  monthYear,
  toMonthKey,
  type MonthKey,
} from "@/lib/finance/month";
import { cn } from "@/lib/utils";

// Replaces an invalid, future or repeated `?month=` with the canonical URL,
// in place (no history entry). Every other param is kept.
export function FinanceMonthCanonicalizer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { today } = useFinanceShell();
  const { canonical } = useFinanceMonth();

  React.useEffect(() => {
    if (!canonical) {
      router.replace(buildFinanceHref(pathname, searchParams, {}, today), { scroll: false });
    }
  }, [canonical, pathname, router, searchParams, today]);

  return null;
}

const STEP = cn(buttonVariants({ variant: "outline", size: "icon-lg" }), "rounded-full");
const STEP_DISABLED = "pointer-events-none opacity-50";

// ◀ Nov 2026 ▶ — the selected month for month-scoped pages. The arrows and
// the grid are links, so each change pushes a history entry and browser back
// restores the previous month. Never past the current month.
export function FinanceMonthPicker({ className }: { className?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { today } = useFinanceShell();
  const { month } = useFinanceMonth();
  const thisMonth = currentMonth(today);
  const [open, setOpen] = React.useState(false);
  const [year, setYear] = React.useState(() => monthYear(month).year);

  const hrefFor = (target: MonthKey) =>
    buildFinanceHref(pathname, searchParams, { [FINANCE_MONTH_PARAM]: target }, today);

  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  const hasPrev = monthYear(prev).year >= FINANCE_MIN_YEAR;
  const hasNext = compareMonths(next, thisMonth) <= 0;
  const thisYear = monthYear(thisMonth).year;

  const handleOpenChange = (nextOpen: boolean) => {
    // Each time it opens, the grid starts on the selected month's year.
    if (nextOpen) setYear(monthYear(month).year);
    setOpen(nextOpen);
  };

  return (
    <div className={cn("flex items-center gap-1.5", className)} role="group" aria-label="Month">
      {hasPrev ? (
        <Link href={hrefFor(prev)} scroll={false} aria-label={`Previous month, ${formatMonth(prev)}`} className={STEP}>
          <ChevronLeft />
        </Link>
      ) : (
        <span aria-disabled className={cn(STEP, STEP_DISABLED)}>
          <ChevronLeft />
        </span>
      )}

      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="min-w-32 rounded-full px-4 tabular-nums"
              aria-label={`Selected month: ${formatMonth(month)}. Choose a month`}
            />
          }
        >
          <CalendarDays />
          {formatMonth(month)}
        </PopoverTrigger>
        <PopoverContent align="center" className="w-72 p-3">
          <div className="mb-2 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous year"
              disabled={year <= FINANCE_MIN_YEAR}
              onClick={() => setYear((value) => value - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="text-sm font-semibold tabular-nums" aria-live="polite">
              {year}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next year"
              disabled={year >= thisYear}
              onClick={() => setYear((value) => value + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <ul className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, index) => {
              const key = toMonthKey(year, index + 1);
              const selected = key === month;
              const future = compareMonths(key, thisMonth) > 0;
              const cell = cn(
                buttonVariants({ variant: selected ? "default" : "ghost", size: "lg" }),
                "w-full",
                !selected && key === thisMonth && "ring-1 ring-border",
              );
              return (
                <li key={key}>
                  {future ? (
                    <span aria-disabled className={cn(cell, STEP_DISABLED)}>
                      {monthName(index + 1)}
                    </span>
                  ) : (
                    <Link
                      href={hrefFor(key)}
                      scroll={false}
                      aria-current={selected ? "date" : undefined}
                      aria-label={formatMonth(key)}
                      onClick={() => setOpen(false)}
                      className={cell}
                    >
                      {monthName(index + 1)}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>

      {hasNext ? (
        <Link href={hrefFor(next)} scroll={false} aria-label={`Next month, ${formatMonth(next)}`} className={STEP}>
          <ChevronRight />
        </Link>
      ) : (
        <span aria-disabled className={cn(STEP, STEP_DISABLED)}>
          <ChevronRight />
        </span>
      )}
    </div>
  );
}
