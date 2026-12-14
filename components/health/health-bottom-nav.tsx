"use client";

import { usePathname } from "next/navigation";
import { Ellipsis, LayoutDashboard } from "lucide-react";

import { FloatingDock } from "@/components/floating-dock";
import { useHealthNavHref } from "@/components/health/health-rail";
import { HEALTH_ACCENT_CLASSES, HEALTH_NAV_ITEMS, isHealthNavItemActive } from "@/lib/health/metrics";

// The health module's floating dock for phones (hidden from md up, where the
// rail shows): the five main destinations, "More", which holds settings, and a
// one-tap jump back to the task tracker. The links keep the current range,
// like the rail's.
export function HealthBottomNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const hrefFor = useHealthNavHref();

  return (
    <FloatingDock
      label="Health navigation"
      className={className}
      items={[
        ...HEALTH_NAV_ITEMS.map((item) => ({
          key: item.key,
          label: item.key === "settings" ? "More" : item.label,
          icon: item.key === "settings" ? Ellipsis : item.icon,
          href: hrefFor(item),
          active: isHealthNavItemActive(item, pathname),
          activeClassName: HEALTH_ACCENT_CLASSES[item.accent].soft,
        })),
        // The other module, so it is never the active tile.
        { key: "task-tracker", label: "Task Tracker", icon: LayoutDashboard, href: "/" },
      ]}
    />
  );
}
