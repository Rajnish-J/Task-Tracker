"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { cn } from "@/lib/utils";

// Range changes run inside a transition (as DashboardShell does for its tag
// filter), so `isPending` flips the moment a range is picked: pages swap in a
// skeleton or dim the old content right away instead of freezing until the
// server render starts streaming. The provider sits in the health shell so the
// header's filter and the page body share one transition.

type HealthRangeTransitionValue = {
  isPending: boolean;
  // router.push inside the transition, without scrolling.
  navigate: (href: string) => void;
};

const HealthRangeTransitionContext = React.createContext<HealthRangeTransitionValue | null>(null);

export function HealthRangeTransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const navigate = React.useCallback(
    (href: string) => {
      startTransition(() => {
        router.push(href, { scroll: false });
      });
    },
    [router],
  );

  const value = React.useMemo(() => ({ isPending, navigate }), [isPending, navigate]);
  return <HealthRangeTransitionContext.Provider value={value}>{children}</HealthRangeTransitionContext.Provider>;
}

export function useHealthRangeTransition(): HealthRangeTransitionValue {
  const value = React.useContext(HealthRangeTransitionContext);
  if (!value) {
    throw new Error("useHealthRangeTransition must be used inside HealthRangeTransitionProvider");
  }
  return value;
}

// While a range change is pending, shows `fallback` (a skeleton shaped like
// the final content) instead of the stale content. Without a fallback the old
// content stays mounted but dimmed and inert.
export function HealthRangePending({
  fallback,
  className,
  children,
}: {
  fallback?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const { isPending } = useHealthRangeTransition();
  if (isPending && fallback) return <>{fallback}</>;
  return (
    <div
      aria-busy={isPending || undefined}
      className={cn("transition-opacity", isPending && "pointer-events-none opacity-60", className)}
    >
      {children}
    </div>
  );
}
