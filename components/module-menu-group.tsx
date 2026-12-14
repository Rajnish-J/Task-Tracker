"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartPulse, LayoutDashboard } from "lucide-react";

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { getActiveModule } from "@/lib/modules";

// Kept for existing imports; the module registry decides.
export function isHealthPath(pathname: string | null): boolean {
  return getActiveModule(pathname) === "health";
}

// "Modules" group shared by the task-tracker space switcher and the health
// profile menu: an action that jumps to the other module, never a selectable
// space (so no check mark). Links are absolute — the health module is
// personal-only, so they are never prefixed with a team basePath.
export function ModuleMenuGroup() {
  const isHealth = isHealthPath(usePathname());

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Modules</DropdownMenuLabel>
      {isHealth ? (
        <DropdownMenuItem render={<Link href="/" />}>
          <LayoutDashboard className="size-4" />
          <span className="flex-1 truncate">Task Tracker</span>
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem render={<Link href="/health" />}>
          <HeartPulse className="size-4" />
          <span className="flex-1 truncate">Health Tracker</span>
        </DropdownMenuItem>
      )}
    </DropdownMenuGroup>
  );
}
