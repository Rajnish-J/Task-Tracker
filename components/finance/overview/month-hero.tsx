import Link from "next/link";
import { ArrowUpRight, CalendarX2 } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { spendProgress } from "@/lib/finance/overview";
import type { OverviewHero } from "@/lib/finance/view-data";
import { cn } from "@/lib/utils";

// The month hero (spec 4 FT-OVER-01): the carry-forward equation in totals
// across every account,
//
//   Carried forward + Income = Available − Spent = Remaining
//
// with a spent-vs-available bar. Every value is the shared ledger's
// MonthSummary, so it equals the Months row for the same month.

type Operator = "+" | "=" | "−";

function Term({
  operator,
  label,
  value,
  negative,
  emphasis,
  sub,
}: {
  operator?: Operator;
  label: string;
  value: number;
  negative?: boolean;
  emphasis?: boolean;
  sub?: React.ReactNode;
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
          {formatMoney(value)}
        </dd>
        {sub ? <dd className="mt-0.5 text-xs text-muted-foreground">{sub}</dd> : null}
      </div>
    </div>
  );
}

function SubLink({ href, children }: { href: string; children: React.ReactNode }) {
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

function SpendBar({ available, spent, month }: { available: number; spent: number; month: MonthKey }) {
  const { pct, overspentBy } = spendProgress({ available, spent });
  const width = pct === null ? 100 : Math.min(pct, 100);
  const tone =
    overspentBy > 0 || pct === null || pct > 100
      ? "bg-rose-500 dark:bg-rose-400"
      : pct >= 80
        ? "bg-amber-500 dark:bg-amber-400"
        : "bg-foreground/70";
  const caption =
    overspentBy > 0
      ? `Overspent by ${formatMoney(overspentBy)}`
      : `${formatMoney(spent)} of ${formatMoney(available)} spent`;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="meter"
        aria-label={`Spent in ${formatMonth(month)}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(width)}
        aria-valuetext={caption}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className={cn("h-full rounded-full transition-[width]", tone)} style={{ width: `${width}%` }} />
      </div>
      <p className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
        <span className={cn(overspentBy > 0 && "font-medium text-destructive")}>{caption}</span>
        {pct !== null && overspentBy === 0 ? <span>{Math.round(pct)}%</span> : null}
      </p>
    </div>
  );
}

export function MonthHero({ hero }: { hero: OverviewHero }) {
  const { summary, previous, next } = hero;
  const statementHref = `/finance/months/${summary.month}`;

  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardContent className="flex flex-col gap-5">
        <dl className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr_auto_1fr] lg:items-start lg:gap-x-4">
          <Term
            label="Carried forward"
            value={summary.carriedForward}
            negative={summary.carriedForward < 0}
            sub={<SubLink href={`/finance/months/${previous}`}>from {formatMonth(previous)}</SubLink>}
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

        <SpendBar available={summary.available} spent={summary.spent} month={summary.month} />

        {summary.adjustments !== 0 ? (
          <p className="text-xs text-muted-foreground">
            Includes{" "}
            <SubLink href={statementHref}>
              {formatMoney(summary.adjustments, { sign: true })} balance adjustments
            </SubLink>
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

// A month before the first month of history (FT-OVER-01 edge case).
export function MonthHeroBeforeStart({ historyStart }: { historyStart: MonthKey }) {
  return (
    <Card className="border-dashed bg-card/60 backdrop-blur">
      <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
        <CalendarX2 className="size-6 text-muted-foreground" aria-hidden />
        <p className="font-medium">No finance data before {formatMonth(historyStart)}</p>
        <Link
          href={`/finance?month=${historyStart}`}
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          Go to {formatMonth(historyStart)}
        </Link>
      </CardContent>
    </Card>
  );
}
