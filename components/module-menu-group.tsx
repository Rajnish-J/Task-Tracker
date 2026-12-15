"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { getActiveModule, otherModules } from "@/lib/modules";

// Kept for existing imports; the module registry decides.
export function isHealthPath(pathname: string | null): boolean {
  return getActiveModule(pathname) === "health";
}

// "Modules" group shared by the task-tracker space switcher and the account
// menu of every module: one action per module other than the current one, in
// MODULES order, never a selectable space (so no check mark). Links are
// absolute: health and finance are personal-only, so they are never prefixed
// with a team basePath.
export function ModuleMenuGroup() {
  const modules = otherModules(getActiveModule(usePathname()));

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Modules</DropdownMenuLabel>
      {modules.map((module) => {
        const Icon = module.icon;
        return (
          <DropdownMenuItem key={module.key} render={<Link href={module.href} />}>
            <Icon className="size-4" />
            <span className="flex-1 truncate">{module.label}</span>
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuGroup>
  );
}
