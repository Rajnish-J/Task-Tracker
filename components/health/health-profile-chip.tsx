"use client";

import { AccountMenu } from "@/components/account-menu";
import { useHealthShell } from "@/components/health/health-shell-context";

// The shared AccountMenu, fed from the health shell's layout data.
export function HealthProfileChip({
  side = "bottom",
  align = "end",
  className,
}: {
  side?: "right" | "bottom" | "top";
  align?: "start" | "end";
  className?: string;
}) {
  const { user, unreadCount } = useHealthShell();
  return <AccountMenu user={user} unreadCount={unreadCount} side={side} align={align} className={className} />;
}
