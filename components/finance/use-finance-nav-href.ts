"use client";

import type { FinanceNavItem } from "@/lib/finance/nav";

// Destination href for a rail or dock item. FT-NAV-08 carries the selected
// month into month-scoped pages.
export function useFinanceNavHref() {
  return (item: FinanceNavItem) => item.href;
}

// Overview, for "home" links (the rail logo, the breadcrumb).
export function useFinanceHomeHref(): string {
  return "/finance";
}
