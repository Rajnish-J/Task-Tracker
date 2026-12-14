"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { getCarryForwardExplanation } from "@/app/finance-actions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { CarryForwardExplanation } from "@/lib/finance/carry-forward";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth, formatMonth, type MonthKey } from "@/lib/finance/month";
import { cn } from "@/lib/utils";

// "Where did this carried-forward come from?" (spec 6 FT-MONTH-03). Wraps a
// Carried forward figure; opening it (click, or Enter / Space on focus) loads
// the breakdown from the server: the previous month's equation, per-account
// shares, opening balances that begin here and any adjustments in it.

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: CarryForwardExplanation | null };

function Line({
  label,
  value,
  strong,
  sign,
}: {
  label: React.ReactNode;
  value: number;
  strong?: boolean;
  sign?: boolean;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong && "font-semibold")}>
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd className="tabular-nums">{formatMoney(value, { sign })}</dd>
    </div>
  );
}

function Explanation({ data }: { data: CarryForwardExplanation }) {
  const { previous } = data;
  return (
    <div className="flex flex-col gap-3 text-sm">
      {previous ? (
        <>
          <p className="font-medium">
            {formatMonth(previous.month)} closed at {formatMoney(previous.closingMinor)}
          </p>
          <dl className="flex flex-col gap-1">
            <Line label="Carried in" value={previous.openingMinor} />
            <Line label="+ Income" value={previous.incomeMinor} />
            <Line label="− Spent" value={previous.spentMinor} />
            {previous.transfersNetMinor !== 0 ? (
              <Line label="± Transfers" value={previous.transfersNetMinor} sign />
            ) : null}
            {previous.adjustmentsMinor !== 0 ? (
              <Line label="± Adjustments" value={previous.adjustmentsMinor} sign />
            ) : null}
            <div className="mt-1 border-t pt-1">
              <Line label={`= ${formatMonth(previous.month)} closing`} value={previous.closingMinor} strong />
            </div>
          </dl>
          {data.adjustments.length > 0 ? (
            <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
              {data.adjustments.map((adjustment, index) => (
                <li key={`${adjustment.date}-${index}`}>
                  Includes {formatMoney(adjustment.amountMinor, { sign: true })} balance adjustment on{" "}
                  {formatDayMonth(adjustment.date)} ({adjustment.accountName})
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="font-medium">First month of your history</p>
      )}

      {data.startingBalances.length > 0 ? (
        <ul className="flex flex-col gap-0.5">
          {data.startingBalances.map((balance, index) => (
            <li key={`${balance.accountName}-${index}`} className="flex items-baseline justify-between gap-3">
              <span className="text-muted-foreground">
                {previous ? "+ " : ""}Opening balance of {balance.accountName}
                {balance.date ? `, set on ${formatDayMonth(balance.date)}` : ""}
              </span>
              <span className="tabular-nums">{formatMoney(balance.amountMinor)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex items-baseline justify-between gap-3 border-t pt-2 font-semibold">
        <span>Carried into {formatMonth(data.month)}</span>
        <span className="tabular-nums">{formatMoney(data.carriedMinor)}</span>
      </div>

      {data.accounts.length > 1 ? (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">By account</p>
          <dl className="flex flex-col gap-0.5">
            {data.accounts.map((account) => (
              <Line
                key={account.id}
                label={account.archived ? `${account.name} (archived)` : account.name}
                value={account.carriedMinor}
              />
            ))}
          </dl>
        </div>
      ) : null}

      {previous ? (
        <Link
          href={`/finance/months/${previous.month}`}
          className="inline-flex items-center gap-0.5 self-start rounded-sm text-xs text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          Open the {formatMonth(previous.month)} statement
          <ArrowUpRight className="size-3" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

export function CarryForwardExplainer({
  month,
  children,
  className,
}: {
  // The month whose Carried forward this figure is.
  month: MonthKey;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, setState] = React.useState<State>({ status: "idle" });
  const hintId = React.useId();
  const contentId = React.useId();

  const load = React.useCallback(async () => {
    setState({ status: "loading" });
    try {
      const result = await getCarryForwardExplanation({ month });
      setState(result.ok ? { status: "ready", data: result.data } : { status: "error", message: result.message });
    } catch {
      setState({ status: "error", message: "Couldn't load this. Check your connection and try again." });
    }
  }, [month]);

  return (
    <Popover
      onOpenChange={(open) => {
        // Reload on every open: an edit elsewhere may have changed the figures.
        if (open) void load();
      }}
    >
      <PopoverTrigger
        aria-describedby={hintId}
        aria-controls={contentId}
        className={cn(
          "relative z-10 cursor-pointer rounded-sm underline decoration-dotted decoration-muted-foreground/60 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
          className,
        )}
      >
        {children}
      </PopoverTrigger>
      <span id={hintId} className="sr-only">
        Shows where the carried forward amount for {formatMonth(month)} comes from.
      </span>
      <PopoverContent id={contentId} align="start" className="w-80 p-4">
        {state.status === "ready" ? (
          state.data ? (
            <Explanation data={state.data} />
          ) : (
            <p className="text-sm text-muted-foreground">There is no history before this month.</p>
          )
        ) : state.status === "error" ? (
          <p role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Loading…
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
