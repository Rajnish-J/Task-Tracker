"use client";

import { useSearchParams } from "next/navigation";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import type { FinanceNavItem } from "@/lib/finance/nav";
import { buildFinanceHref, FINANCE_MONTH_PARAM, parseFinanceMonth } from "@/lib/finance/month";

// The selected month from the URL (the current month when absent or invalid).
export function useFinanceMonth() {
  const { today } = useFinanceShell();
  const searchParams = useSearchParams();
  return parseFinanceMonth(searchParams.getAll(FINANCE_MONTH_PARAM), today);
}

// Destination href for a rail, dock or More-sheet item. Month-scoped pages
// get the selected month (and no other params); the rest get a bare href.
export function useFinanceNavHref() {
  const { today } = useFinanceShell();
  const { month } = useFinanceMonth();
  return (item: FinanceNavItem) =>
    item.monthScoped ? buildFinanceHref(item.href, null, { [FINANCE_MONTH_PARAM]: month }, today) : item.href;
}

// Overview for the selected month, for "home" links (the rail logo, the
// breadcrumb).
export function useFinanceHomeHref(): string {
  const { today } = useFinanceShell();
  const { month } = useFinanceMonth();
  return buildFinanceHref("/finance", null, { [FINANCE_MONTH_PARAM]: month }, today);
}
