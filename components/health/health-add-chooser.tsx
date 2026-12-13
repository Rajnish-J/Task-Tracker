"use client";

import { Plus } from "lucide-react";

import { useHealthAdd } from "@/components/health/health-add-provider";
import { preloadAddDialog } from "@/components/health/health-add-registry";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HEALTH_ACCENT_CLASSES, HEALTH_ADD_KINDS, HEALTH_ADD_OPTIONS } from "@/lib/health/metrics";

// The dashboard header's "+ Add" with no kind: the user picks what to log and
// the add provider opens that dialog. The dashboard never picks a metric
// itself.
export function HealthAddChooser() {
  const { isOpen, openAdd } = useHealthAdd();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" className="rounded-full" disabled={isOpen} />}>
        <Plus />
        Add
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>What are you adding?</DropdownMenuLabel>
          {HEALTH_ADD_KINDS.map((kind) => {
            const { label, icon: Icon, accent } = HEALTH_ADD_OPTIONS[kind];
            return (
              <DropdownMenuItem
                key={kind}
                onClick={() => openAdd({ kind })}
                onPointerEnter={() => preloadAddDialog(kind)}
              >
                <Icon className={HEALTH_ACCENT_CLASSES[accent].text} />
                {label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
