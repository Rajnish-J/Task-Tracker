"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { DueRow } from "@/components/finance/recurring/due-row";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatMoney, sumMinor } from "@/lib/finance/money";
import type { DueRecurring } from "@/lib/finance/recurring-queries";

// "Due this month" (spec 4 FT-OVER-04): unposted items of confirm-mode
// recurring rules, missed months included, with one-tap Post and Skip. The
// amount can be changed before posting. A post revalidates the page, so the
// hero, budgets and recent transactions refresh together.

export function DueRecurringCard({ due, today }: { due: DueRecurring; today: string }) {
  const total = sumMinor(due.items.map((item) => item.rule.amountMinor));

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Due this month</CardTitle>
        <CardAction>
          <Link
            href="/finance/recurring"
            className="inline-flex items-center gap-0.5 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            Recurring
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {due.items.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">Nothing due right now.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-muted-foreground tabular-nums">
              {due.items.length} {due.items.length === 1 ? "item" : "items"} · {formatMoney(total)}
            </p>
            <ScrollArea viewportClassName="max-h-80">
              <ul className="flex flex-col gap-2 pr-2">
                {due.items.map((item) => (
                  <DueRow key={`${item.ruleId}|${item.month}`} item={item} today={today} />
                ))}
              </ul>
            </ScrollArea>
          </>
        )}
      </CardContent>
    </Card>
  );
}
