import { Skeleton } from "@/components/ui/skeleton";

// Loading state for /finance. Mirrors the final grid (header, hero, then the
// accounts / budgets / due row, recent transactions and the trend), so
// nothing shifts when the data arrives.
export function OverviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-9 w-full max-w-sm rounded-full" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-52 rounded-xl sm:h-40" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-80 rounded-xl lg:col-span-2" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
