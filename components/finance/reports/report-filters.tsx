"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { MonthsAccountFilter } from "@/components/finance/months/months-account-filter";
import { REPORT_RANGE_LABELS, REPORT_RANGE_VALUES, type ReportRange } from "@/lib/finance/constants";
import { DEFAULT_REPORT_RANGE } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// The Reports filters (spec 10 FT-REPORT-01): the range as a row of buttons
// and the account as a select. Both live in the URL (`?range=`, `?account=`),
// so back/forward and sharing work. The default range is left out of the URL.
export function ReportFilters({
  range,
  accounts,
  accountId,
}: {
  range: ReportRange;
  accounts: { id: string; name: string }[];
  accountId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = React.useTransition();

  function pick(next: ReportRange) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === DEFAULT_REPORT_RANGE) params.delete("range");
    else params.set("range", next);
    const query = params.toString();
    startTransition(() => router.push(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Range" className="flex flex-wrap gap-1 rounded-lg border bg-card/60 p-1">
        {REPORT_RANGE_VALUES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === range}
            onClick={() => pick(value)}
            className={cn(
              "h-7 rounded-md px-2.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === range ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {REPORT_RANGE_LABELS[value]}
          </button>
        ))}
      </div>
      <MonthsAccountFilter accounts={accounts} value={accountId} />
    </div>
  );
}
