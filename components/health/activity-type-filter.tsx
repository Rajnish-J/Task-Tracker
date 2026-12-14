"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPE_VALUES, type ActivityType } from "@/lib/health/constants";
import { buildHealthHref } from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Filter chips for the workouts page (spec 7 HT-ACT-04), kept in `?type=` so
// the view survives a reload or a shared link. The range and any other params
// stay as they are.
export function ActivityTypeFilter({ active }: { active: ActivityType | null }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const options: { value: ActivityType | null; label: string }[] = [
    { value: null, label: "All" },
    ...ACTIVITY_TYPE_VALUES.map((value) => ({ value, label: ACTIVITY_TYPE_LABELS[value] })),
  ];

  return (
    <ScrollArea className="w-full">
      <nav aria-label="Filter workouts by type" className="flex w-max gap-2 pb-2">
        {options.map((option) => {
          const selected = option.value === active;
          return (
            <Link
              key={option.label}
              href={buildHealthHref(pathname, searchParams, { type: option.value })}
              scroll={false}
              aria-current={selected ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                selected
                  ? "border-indigo-500/60 bg-indigo-500/15 font-medium text-indigo-700 dark:border-indigo-400/50 dark:text-indigo-300"
                  : "bg-card/60 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}
