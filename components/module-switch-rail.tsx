"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { RailTooltip, useRailExpanded } from "@/components/rail-parts";
import { RAIL_BUTTON_IDLE, railButton } from "@/components/rail-styles";
import { getActiveModule, otherModules } from "@/lib/modules";
import { cn } from "@/lib/utils";

// The rail's module cluster: a divider, then one round button per module
// other than the current one. Shared by the health and finance rails; phones
// switch modules from the account menu (and finance's More sheet) instead.
export function ModuleSwitchRail() {
  const modules = otherModules(getActiveModule(usePathname()));
  const expanded = useRailExpanded();

  return (
    <>
      <div aria-hidden className={cn("my-1 h-px shrink-0 bg-border", expanded ? "mx-3" : "w-8")} />
      {modules.map((module) => {
        const Icon = module.icon;
        const label = `Switch to ${module.label}`;
        return (
          <RailTooltip key={module.key} label={label}>
            <Link href={module.href} aria-label={label} className={railButton(expanded, RAIL_BUTTON_IDLE)}>
              <Icon className="size-5 shrink-0" />
              {expanded ? <span className="truncate">{module.label}</span> : null}
            </Link>
          </RailTooltip>
        );
      })}
    </>
  );
}
