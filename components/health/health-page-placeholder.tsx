import type { LucideIcon } from "lucide-react";
import { Construction } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { HEALTH_ACCENT_CLASSES, type HealthAccent } from "@/lib/health/metrics";
import { cn } from "@/lib/utils";

// Empty state for health pages whose content lands in a later spec.
export function HealthPagePlaceholder({
  title = "Coming soon",
  message,
  icon: Icon = Construction,
  accent = "emerald",
}: {
  title?: string;
  message: string;
  icon?: LucideIcon;
  accent?: HealthAccent;
}) {
  return (
    <Card className="border-dashed bg-card/60 backdrop-blur">
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-2xl",
            HEALTH_ACCENT_CLASSES[accent].soft,
          )}
        >
          <Icon className="size-6" />
        </span>
        <p className="text-base font-medium">{title}</p>
        <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      </CardContent>
    </Card>
  );
}
