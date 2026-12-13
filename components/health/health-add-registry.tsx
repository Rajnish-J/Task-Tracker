"use client";

import * as React from "react";
import dynamic from "next/dynamic";

import type { BodyMetricPrefill } from "@/components/health/body-metric-dialog";
import type { BurnWeight } from "@/lib/health/calculations";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import type { AddKind, HealthAddTarget } from "@/lib/health/metrics";

// Which dialog each add kind opens (spec 9 HT-ADD-01). The dialogs are code
// split: none of them is downloaded until its button is hovered, focused or
// pressed, so the add button itself imports no form.

// What every add dialog needs, loaded once by the health layout.
export type HealthAddData = {
  today: string;
  burnWeight: BurnWeight;
  recentFoods: FoodSearchResult[];
  latestWeighIn: BodyMetricPrefill | null;
};

export type AddDialogProps = {
  target: HealthAddTarget;
  data: HealthAddData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete: (open: boolean) => void;
  onBack?: () => void;
};

const loaders = {
  food: () => import("@/components/health/meal-log-dialog"),
  water: () => import("@/components/health/water-log-dialog"),
  activity: () => import("@/components/health/activity-log-dialog"),
  weight: () => import("@/components/health/body-metric-dialog"),
} satisfies Record<AddKind, () => Promise<unknown>>;

const MealLogDialog = dynamic(() => import("@/components/health/meal-log-dialog").then((m) => m.MealLogDialog), {
  ssr: false,
});
const WaterLogDialog = dynamic(() => import("@/components/health/water-log-dialog").then((m) => m.WaterLogDialog), {
  ssr: false,
});
const ActivityLogDialog = dynamic(
  () => import("@/components/health/activity-log-dialog").then((m) => m.ActivityLogDialog),
  { ssr: false },
);
const BodyMetricDialog = dynamic(() => import("@/components/health/body-metric-dialog").then((m) => m.BodyMetricDialog), {
  ssr: false,
});

// The open state every dialog takes from the provider.
const control = ({ target, open, onOpenChange, onOpenChangeComplete, onBack }: AddDialogProps) => ({
  open,
  onOpenChange,
  onOpenChangeComplete,
  onBack,
  defaultLogDate: target.defaults?.logDate,
  trigger: null,
});

export const ADD_REGISTRY: Record<AddKind, (props: AddDialogProps) => React.ReactNode> = {
  food: (props) => <MealLogDialog today={props.data.today} recentFoods={props.data.recentFoods} {...control(props)} />,
  water: (props) => <WaterLogDialog today={props.data.today} {...control(props)} />,
  // Straight from the chooser (no preset) it opens as a workout: every type,
  // walking included, is one tap away.
  activity: (props) => (
    <ActivityLogDialog
      today={props.data.today}
      burnWeight={props.data.burnWeight}
      mode={props.target.preset ?? "workout"}
      {...control(props)}
    />
  ),
  weight: (props) => (
    <BodyMetricDialog today={props.data.today} latest={props.data.latestWeighIn} {...control(props)} />
  ),
};

// Starts downloading a dialog before it is needed (hover/focus on a button).
export function preloadAddDialog(kind: AddKind): void {
  void loaders[kind]().catch(() => {
    // A failed preload is retried by the real open.
  });
}
