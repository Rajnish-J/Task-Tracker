"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { BodyMetricDialog, type BodyMetricPrefill } from "@/components/health/body-metric-dialog";
import { MealLogDialog } from "@/components/health/meal-log-dialog";
import { WaterLogDialog } from "@/components/health/water-log-dialog";
import type { BurnWeight } from "@/lib/health/calculations";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { buildHealthHref } from "@/lib/health/range";

// The add dialogs the dashboard can open (spec 8 HT-DASH-06/07). Each one
// already opens from its `?add=<kind>` deep link and drops the param on close,
// and each refreshes the route after a save, so the dashboard updates for the
// same range. Spec 9 (HT-ADD-01/02) replaces this with the shared AddButton
// and metric registry.

export const HEALTH_ADD_KINDS = ["food", "water", "steps", "workout", "weight"] as const;
export type HealthAddKind = (typeof HEALTH_ADD_KINDS)[number];

// Mounts every add dialog without a trigger; they open from `?add=`.
export function HealthAddDialogs({
  today,
  burnWeight,
  recentFoods,
  latestWeighIn,
}: {
  today: string;
  burnWeight: BurnWeight;
  recentFoods: FoodSearchResult[];
  latestWeighIn: BodyMetricPrefill | null;
}) {
  return (
    <>
      <MealLogDialog today={today} recentFoods={recentFoods} trigger={null} deepLink />
      <WaterLogDialog today={today} trigger={null} deepLink />
      <ActivityLogDialog today={today} burnWeight={burnWeight} mode="steps" trigger={null} deepLink />
      <ActivityLogDialog today={today} burnWeight={burnWeight} mode="workout" trigger={null} deepLink />
      <BodyMetricDialog today={today} latest={latestWeighIn} trigger={null} deepLink />
    </>
  );
}

// Opens one of the dialogs above by setting `?add=<kind>` on the current URL,
// keeping the range. replaceState updates useSearchParams without a server
// round-trip or a history entry, so Back never reopens a dialog.
export function useOpenHealthAdd(): (kind: HealthAddKind) => void {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return React.useCallback(
    (kind: HealthAddKind) => {
      window.history.replaceState(null, "", buildHealthHref(pathname, searchParams, { add: kind }));
    },
    [pathname, searchParams],
  );
}
