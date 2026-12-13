"use client";

import * as React from "react";
import { LayoutDashboard, LayoutGrid } from "lucide-react";

import { HealthDashboardSkeleton } from "@/components/health/health-dashboard-skeleton";
import { HealthRangePending } from "@/components/health/health-range-transition";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  HEALTH_DASHBOARD_VIEW_COOKIE,
  HEALTH_DASHBOARD_VIEW_LABELS,
  parseHealthDashboardView,
  type HealthDashboardView,
} from "@/lib/health/dashboard-view";

// Lets the user choose how the dashboard is laid out: "Dashboard" (goal,
// insights, charts and recent activity) or "Cards" (the 11 metric cards).
// Both views are rendered on the server from the same data; switching is
// instant and only remembers the pick in a cookie for the next visit. The
// tabs and the range summary stay put while a range change is pending; only
// the active view is swapped for its skeleton.

const ICONS = { dashboard: LayoutDashboard, cards: LayoutGrid } as const;

function rememberView(view: HealthDashboardView) {
  document.cookie = `${HEALTH_DASHBOARD_VIEW_COOKIE}=${view}; path=/health; max-age=31536000; samesite=lax`;
}

export function HealthDashboardViews({
  initialView,
  summary,
  dashboard,
  cards,
}: {
  initialView: HealthDashboardView;
  summary: React.ReactNode;
  dashboard: React.ReactNode;
  cards: React.ReactNode;
}) {
  const [view, setView] = React.useState(initialView);

  return (
    <Tabs
      value={view}
      onValueChange={(value) => {
        const next = parseHealthDashboardView(String(value));
        setView(next);
        rememberView(next);
      }}
      className="gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {summary}
        <TabsList aria-label="Dashboard layout">
          {(["dashboard", "cards"] as const).map((key) => {
            const Icon = ICONS[key];
            return (
              <TabsTrigger key={key} value={key} className="px-3">
                <Icon aria-hidden />
                {HEALTH_DASHBOARD_VIEW_LABELS[key]}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>
      <TabsContent value="dashboard">
        <HealthRangePending fallback={<HealthDashboardSkeleton view="dashboard" />}>{dashboard}</HealthRangePending>
      </TabsContent>
      <TabsContent value="cards">
        <HealthRangePending fallback={<HealthDashboardSkeleton view="cards" />}>{cards}</HealthRangePending>
      </TabsContent>
    </Tabs>
  );
}
