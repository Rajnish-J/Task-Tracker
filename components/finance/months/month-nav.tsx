import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { cn } from "@/lib/utils";

// ◀ Prev / Next ▶ on the statement (spec 6 FT-MONTH-04). Every month between
// the start of history and the current one is reachable, gap months included;
// the ends are disabled rather than hidden so the controls don't jump. The
// account scope travels with the link.
export function MonthNav({
  previous,
  next,
  account,
}: {
  // null: nothing before (start of history) / after (the current month).
  previous: MonthKey | null;
  next: MonthKey | null;
  account: string | null;
}) {
  const suffix = account ? `?account=${account}` : "";
  const base = cn(buttonVariants({ variant: "outline", size: "sm" }));
  return (
    <nav aria-label="Month navigation" className="flex items-center gap-2 print:hidden">
      {previous ? (
        <Link href={`/finance/months/${previous}${suffix}`} className={base} rel="prev">
          <ChevronLeft aria-hidden />
          {formatMonth(previous)}
        </Link>
      ) : (
        <span aria-disabled="true" className={cn(base, "pointer-events-none opacity-50")}>
          <ChevronLeft aria-hidden />
          Prev
        </span>
      )}
      {next ? (
        <Link href={`/finance/months/${next}${suffix}`} className={base} rel="next">
          {formatMonth(next)}
          <ChevronRight aria-hidden />
        </Link>
      ) : (
        <span aria-disabled="true" className={cn(base, "pointer-events-none opacity-50")}>
          Next
          <ChevronRight aria-hidden />
        </span>
      )}
    </nav>
  );
}
