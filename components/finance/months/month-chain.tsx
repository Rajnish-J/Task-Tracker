import Link from "next/link";
import { ArrowUp } from "lucide-react";

import { CarryForwardExplainer } from "@/components/finance/months/carry-forward-explainer";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth } from "@/lib/finance/month";
import type { ChainRow, YearGroup } from "@/lib/finance/months";
import type { MonthSummary } from "@/lib/finance/ledger";
import { cn } from "@/lib/utils";

// The carry-forward chain (spec 6 FT-MONTH-01): every month newest first,
// grouped by year, each row's Remaining becoming the next month's Carried
// forward. A table on md and up, a card per month on phones.

function href(month: string, account: string | null): string {
  return `/finance/months/${month}${account ? `?account=${account}` : ""}`;
}

function gapLabel(row: Extract<ChainRow, { type: "gap" }>): string {
  return row.months === 1 ? formatMonth(row.to) : `${formatMonth(row.from)} – ${formatMonth(row.to)}`;
}

function yearSummary(group: YearGroup): string {
  return `Income ${formatMoney(group.incomeMinor)} · Spent ${formatMoney(group.spentMinor)} · Net ${formatMoney(group.netMinor, { sign: true })}`;
}

function Remaining({ summary, feeds }: { summary: MonthSummary; feeds: boolean }) {
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {summary.isDeficit ? <Badge variant="destructive">Overspent</Badge> : null}
      <span className={cn("font-semibold tabular-nums", summary.isDeficit && "text-destructive")}>
        {formatMoney(summary.remaining)}
      </span>
      {/* Feeds the month above it. */}
      {feeds ? <ArrowUp aria-hidden className="size-3 text-muted-foreground" /> : <span className="size-3" />}
    </span>
  );
}

export function MonthChain({
  groups,
  showAdjustments,
  account,
}: {
  groups: YearGroup[];
  showAdjustments: boolean;
  account: string | null;
}) {
  const columns = showAdjustments ? 6 : 5;
  const newest = groups[0]?.rows[0];

  return (
    <>
      {/* md and up */}
      <ScrollArea className="hidden rounded-xl border md:block" viewportClassName="max-h-[calc(100svh-18rem)] min-h-64">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Each month&apos;s remaining balance is carried forward into the next month.
          </caption>
          <thead className="sticky top-0 z-20 bg-background text-xs text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="px-3 py-2 text-left font-medium">Month</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Carried forward</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Income</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Spent</th>
              {showAdjustments ? <th scope="col" className="px-3 py-2 text-right font-medium">Adjustments</th> : null}
              <th scope="col" className="px-3 py-2 text-right font-medium">Remaining → next</th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.year}>
              <tr>
                <th
                  colSpan={columns}
                  scope="colgroup"
                  className="sticky top-8 z-10 border-y bg-muted/80 px-3 py-1.5 text-left backdrop-blur"
                >
                  <span className="flex flex-wrap items-center justify-between gap-x-4 text-xs font-semibold">
                    {group.year}
                    <span className="font-normal text-muted-foreground tabular-nums">{yearSummary(group)}</span>
                  </span>
                </th>
              </tr>
              {group.rows.map((row) =>
                row.type === "gap" ? (
                  <tr key={`gap-${row.from}`} className="border-b text-muted-foreground last:border-b-0">
                    <td colSpan={columns} className="px-3 py-2 text-xs">
                      {gapLabel(row)} · no activity · {formatMoney(row.carried)} carried through
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={row.summary.month}
                    className="relative border-b last:border-b-0 hover:bg-muted/40 focus-within:bg-muted/40"
                  >
                    <td className="px-3 py-2.5 font-medium">
                      {/* The link's ::after covers the whole row, so it is all clickable. */}
                      <Link
                        href={href(row.summary.month, account)}
                        className="outline-none after:absolute after:inset-0 focus-visible:underline"
                      >
                        {formatMonth(row.summary.month)}
                      </Link>
                      {row.summary.isInProgress ? (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">so far</span>
                      ) : null}
                    </td>
                    <td className={cn("px-3 py-2.5 text-right tabular-nums", row.summary.carriedForward < 0 && "text-destructive")}>
                      <CarryForwardExplainer month={row.summary.month}>
                        {formatMoney(row.summary.carriedForward)}
                      </CarryForwardExplainer>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(row.summary.income)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(row.summary.spent)}</td>
                    {showAdjustments ? (
                      <td className="px-3 py-2.5 text-right text-muted-foreground tabular-nums">
                        {row.summary.adjustments === 0 ? "—" : formatMoney(row.summary.adjustments, { sign: true })}
                      </td>
                    ) : null}
                    <td className="px-3 py-2.5 text-right">
                      <Remaining summary={row.summary} feeds={row !== newest} />
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          ))}
        </table>
      </ScrollArea>

      {/* Phones: a card per month with the four key numbers. */}
      <div className="flex flex-col gap-5 md:hidden">
        {groups.map((group) => (
          <section key={group.year} aria-label={String(group.year)} className="flex flex-col gap-2">
            <h2 className="px-1 text-xs font-semibold">
              {group.year}
              <span className="mt-0.5 block font-normal text-muted-foreground tabular-nums">{yearSummary(group)}</span>
            </h2>
            <ul className="flex flex-col gap-2">
              {group.rows.map((row) =>
                row.type === "gap" ? (
                  <li key={`gap-${row.from}`} className="rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground">
                    {gapLabel(row)} · no activity · {formatMoney(row.carried)} carried through
                  </li>
                ) : (
                  <li key={row.summary.month}>
                    <Link
                      href={href(row.summary.month, account)}
                      className="flex flex-col gap-2 rounded-xl border bg-card/60 px-3 py-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span className="flex items-center justify-between gap-2 font-medium">
                        {formatMonth(row.summary.month)}
                        <Remaining summary={row.summary} feeds={false} />
                      </span>
                      <dl className="grid grid-cols-3 gap-2 text-xs">
                        <div>
                          <dt className="text-muted-foreground">Carried</dt>
                          <dd className="tabular-nums">{formatMoney(row.summary.carriedForward)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Income</dt>
                          <dd className="tabular-nums">{formatMoney(row.summary.income)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Spent</dt>
                          <dd className="tabular-nums">{formatMoney(row.summary.spent)}</dd>
                        </div>
                      </dl>
                    </Link>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
