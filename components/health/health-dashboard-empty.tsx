"use client";

import { Apple, Footprints, GlassWater, NotebookPen } from "lucide-react";

import { useOpenHealthAdd, type HealthAddKind } from "@/components/health/health-add-dialogs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

// Shown instead of the cards and charts when nothing is logged in the range
// (spec 8 HT-DASH-06), with the three primary add actions. Each opens its
// dialog right here on the dashboard.

const ACTIONS: { kind: HealthAddKind; label: string; icon: typeof Apple }[] = [
  { kind: "food", label: "Log food", icon: Apple },
  { kind: "water", label: "Add water", icon: GlassWater },
  { kind: "steps", label: "Log activity", icon: Footprints },
];

export function HealthDashboardEmpty({ rangeLabel }: { rangeLabel: string }) {
  const openAdd = useOpenHealthAdd();
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400">
          <NotebookPen className="size-6" aria-hidden />
        </span>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Nothing logged yet</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            {rangeLabel === "Today" ? "Nothing is logged for today." : `Nothing is logged in the ${rangeLabel.toLowerCase()}.`}{" "}
            Add a meal, a drink or some activity to fill in your dashboard.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {ACTIONS.map(({ kind, label, icon: Icon }) => (
            <Button key={kind} type="button" variant={kind === "food" ? "default" : "outline"} onClick={() => openAdd(kind)}>
              <Icon />
              {label}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
