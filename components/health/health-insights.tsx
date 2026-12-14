import { Flame, Footprints, GlassWater, Lightbulb, Scale } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HEALTH_ACCENT_CLASSES, type HealthAccent } from "@/lib/health/metrics";
import { MIN_INSIGHT_DAYS, type Insight } from "@/lib/health/progress";
import { cn } from "@/lib/utils";

const META: Record<Insight["key"], { icon: React.ComponentType<{ className?: string }>; accent: HealthAccent }> = {
  calories: { icon: Flame, accent: "amber" },
  steps: { icon: Footprints, accent: "violet" },
  water: { icon: GlassWater, accent: "sky" },
  net: { icon: Scale, accent: "indigo" },
};

// Two-to-three neutral insight lines for the dashboard (spec 3 HT-METRIC-06).
export function HealthInsights({ insights, windowDays }: { insights: Insight[]; windowDays: number }) {
  return (
    <Card className="bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Lightbulb className="size-4 text-amber-500" />
          Insights
        </CardTitle>
        <CardDescription>Last {windowDays} days</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {insights.map((insight) => {
            const { icon: Icon, accent } = META[insight.key];
            return (
              <li key={insight.key} className="flex gap-3">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-lg",
                    HEALTH_ACCENT_CLASSES[accent].soft,
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{insight.label}</p>
                  <p className="text-muted-foreground">
                    {insight.text ??
                      `Not enough data yet: ${insight.loggedDays} of ${MIN_INSIGHT_DAYS} days logged.`}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
