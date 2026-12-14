import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { CarryForwardExplainer } from "@/components/finance/months/carry-forward-explainer";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import type { MonthSummary } from "@/lib/finance/ledger";
import { cn } from "@/lib/utils";

// The carry-forward equation, shared by the Overview hero (spec 4) and the
// month statement (spec 6):
//
//   Carried forward + Income = Available − Spent = Remaining

type Operator = "+" | "=" | "−";

function Term({
  operator,
  label,
  value,
  negative,
  emphasis,
  sub,
  explainMonth,
}: {
  operator?: Operator;
  label: string;
  value: number;
  negative?: boolean;
  emphasis?: boolean;
  sub?: React.ReactNode;
  // Makes the value a button that explains where it came from (FT-MONTH-03).
  explainMonth?: MonthKey;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 lg:contents">
      {operator ? (
        <span
          aria-hidden
          className="mt-6 w-4 shrink-0 text-center text-lg font-light text-muted-foreground lg:w-auto"
        >
          {operator}
        </span>
      ) : (
        <span aria-hidden className="w-4 shrink-0 lg:hidden" />
      )}
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
        <dd
          className={cn(
            "mt-1 truncate font-semibold tracking-tight tabular-nums",
            emphasis ? "text-3xl" : "text-2xl",
            negative && "text-destructive",
          )}
        >
          {explainMonth ? (
            <CarryForwardExplainer month={explainMonth}>{formatMoney(value)}</CarryForwardExplainer>
          ) : (
            formatMoney(value)
          )}
        </dd>
        {sub ? <dd className="mt-0.5 text-xs text-muted-foreground">{sub}</dd> : null}
      </div>
    </div>
  );
}

export function SubLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-0.5 rounded-sm underline-offset-2 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      {children}
      <ArrowUpRight className="size-3" aria-hidden />
    </Link>
  );
}

export function CarryForwardEquation({
  summary,
  previous,
  next,
  explain = true,
  account = null,
}: {
  summary: MonthSummary;
  // The month before this one, or null in the first month of history.
  previous: MonthKey | null;
  next: MonthKey;
  // The Carried forward figure opens its drill-down. Off for one account's
  // statement, whose figure the all-accounts drill-down would not match.
  explain?: boolean;
  // Keeps a statement's account scope on the "from <month>" link.
  account?: string | null;
}) {
  return (
    <dl className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr] lg:items-start lg:gap-x-4">
      <Term
        label="Carried forward"
        value={summary.carriedForward}
        negative={summary.carriedForward < 0}
        explainMonth={explain ? summary.month : undefined}
        sub={
          previous ? (
            <SubLink href={`/finance/months/${previous}${account ? `?account=${account}` : ""}`}>from {formatMonth(previous)}</SubLink>
          ) : (
            "opening balance"
          )
        }
      />
      <Term operator="+" label="Income" value={summary.income} />
      <Term operator="=" label="Available" value={summary.available} negative={summary.available < 0} />
      <Term operator="−" label="Spent" value={summary.spent} />
      <Term
        operator="="
        label="Remaining"
        value={summary.remaining}
        negative={summary.isDeficit}
        emphasis
        sub={
          summary.isInProgress
            ? "so far"
            : summary.isDeficit
              ? `Overspent · carries to ${formatMonth(next)}`
              : `carries to ${formatMonth(next)}`
        }
      />
    </dl>
  );
}
