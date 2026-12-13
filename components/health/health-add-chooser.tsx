"use client";

import { Apple, Dumbbell, Footprints, GlassWater, Plus, Scale, type LucideIcon } from "lucide-react";

import { useOpenHealthAdd, type HealthAddKind } from "@/components/health/health-add-dialogs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HEALTH_ACCENT_CLASSES, type HealthAccent } from "@/lib/health/metrics";

// The dashboard header's "+ Add" (spec 8 HT-DASH-07, minimal version): the
// user picks what to log and the matching dialog opens on the dashboard (see
// HealthAddDialogs). The dashboard never picks a metric itself. Spec 9
// (HT-ADD-01/02) replaces this with the shared AddButton, metric registry and
// category chooser.

const OPTIONS: { kind: HealthAddKind; label: string; icon: LucideIcon; accent: HealthAccent }[] = [
  { kind: "food", label: "Food", icon: Apple, accent: "amber" },
  { kind: "water", label: "Water", icon: GlassWater, accent: "sky" },
  { kind: "steps", label: "Steps", icon: Footprints, accent: "violet" },
  { kind: "workout", label: "Workout", icon: Dumbbell, accent: "indigo" },
  { kind: "weight", label: "Weight", icon: Scale, accent: "rose" },
];

export function HealthAddChooser() {
  const openAdd = useOpenHealthAdd();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" className="rounded-full" />}>
        <Plus />
        Add
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>What do you want to log?</DropdownMenuLabel>
          {OPTIONS.map(({ kind, label, icon: Icon, accent }) => (
            <DropdownMenuItem key={kind} onClick={() => openAdd(kind)}>
              <Icon className={HEALTH_ACCENT_CLASSES[accent].text} />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
