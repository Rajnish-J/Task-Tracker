"use client";

import { AccountMenu } from "@/components/account-menu";
import { useFinanceShell } from "@/components/finance/finance-shell-context";

// The shared AccountMenu, fed from the finance shell's layout data. The menu
// reads the module from the pathname, so it shows the finance chip and
// offers Task Tracker and Health Tracker.
export function FinanceProfileChip({
  side = "bottom",
  align = "end",
  className,
}: {
  side?: "right" | "bottom" | "top";
  align?: "start" | "end";
  className?: string;
}) {
  const { user, unreadCount } = useFinanceShell();
  return <AccountMenu user={user} unreadCount={unreadCount} side={side} align={align} className={className} />;
}
