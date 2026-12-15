"use client";

import * as React from "react";

import { CategoryBreakdown } from "@/components/finance/reports/category-breakdown";
import { CategoryTrend } from "@/components/finance/reports/category-trend";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CategoryBreakdown as Breakdown, CategoryKind, CategoryTrend as Trend } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

export type CategoryReport = { breakdown: Breakdown; trend: Trend };

const TABS: { kind: CategoryKind; label: string }[] = [
  { kind: "expense", label: "Spending" },
  { kind: "income", label: "Income" },
];

// The categories card (spec 10 FT-REPORT-04): a Spending / Income tab over the
// breakdown and the trend. Both tabs are computed on the server.
export function CategoriesSection({ reports }: { reports: Record<CategoryKind, CategoryReport> }) {
  const [kind, setKind] = React.useState<CategoryKind>("expense");
  const report = reports[kind];

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Where the money goes</CardTitle>
        <CardDescription>Categories over the range. Archived categories still count for the months they were used.</CardDescription>
        <div role="group" aria-label="Category view" className="flex w-fit gap-1 rounded-lg border p-1">
          {TABS.map((tab) => (
            <button
              key={tab.kind}
              type="button"
              aria-pressed={kind === tab.kind}
              onClick={() => setKind(tab.kind)}
              className={cn(
                "h-7 rounded-md px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                kind === tab.kind ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <CategoryBreakdown breakdown={report.breakdown} kind={kind} />
        {report.trend.series.length > 0 ? <CategoryTrend trend={report.trend} kind={kind} /> : null}
      </CardContent>
    </Card>
  );
}
