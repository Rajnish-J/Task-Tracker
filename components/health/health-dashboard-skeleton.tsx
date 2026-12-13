import { Skeleton } from "@/components/ui/skeleton";
import { DASHBOARD_CARD_ORDER } from "@/lib/health/dashboard-cards";

// Placeholder in the dashboard's final shape (summary strip, the 11-card grid
// in 3 / 2 / 1 columns, the goal row, the 2 × 2 charts and the recent panel),
// so nothing shifts when the data arrives. `withHeader` adds the page header
// for the route's loading.tsx; during a range change the real header stays.
export function HealthDashboardSkeleton({ withHeader = false }: { withHeader?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="flex flex-col">
      {withHeader ? (
        <div className="mb-6 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-9 w-full max-w-md rounded-full" />
        </div>
      ) : null}
      <Skeleton className="mb-4 h-5 w-72 max-w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DASHBOARD_CARD_ORDER.map((key) => (
          <Skeleton key={key} className="h-44 rounded-xl" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-56 rounded-xl lg:col-span-3" />
        <Skeleton className="h-56 rounded-xl lg:col-span-2" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-80 rounded-xl" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-48 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
