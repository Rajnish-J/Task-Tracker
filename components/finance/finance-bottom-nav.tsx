"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Ellipsis } from "lucide-react";

import { FinanceMoreSheet } from "@/components/finance/finance-more-sheet";
import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useFinanceNavHref } from "@/components/finance/use-finance-nav-href";
import { FloatingDock } from "@/components/floating-dock";
import {
  FINANCE_ACCENT_CLASSES,
  FINANCE_DOCK_KEYS,
  FINANCE_MORE_KEYS,
  getFinanceNavItem,
  isFinanceNavItemActive,
} from "@/lib/finance/nav";

const dockItems = FINANCE_DOCK_KEYS.map(getFinanceNavItem);
const moreItems = FINANCE_MORE_KEYS.map(getFinanceNavItem);

// The finance module's floating dock for phones (hidden from md up, where the
// rail shows): the four most-used pages and the chat, then "More", a button that opens a
// sheet with the rest and the module switch. "More" reads as active on any
// page that lives in the sheet.
export function FinanceBottomNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const hrefFor = useFinanceNavHref();
  const { overBudget } = useFinanceShell();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const moreActive = moreItems.some((item) => isFinanceNavItemActive(item, pathname));

  return (
    <>
      <FloatingDock
        label="Finance navigation"
        className={className}
        items={[
          ...dockItems.map((item) => ({
            key: item.key,
            label: item.label,
            icon: item.icon,
            href: hrefFor(item),
            active: isFinanceNavItemActive(item, pathname),
            activeClassName: FINANCE_ACCENT_CLASSES[item.accent].soft,
            badge: item.key === "budgets" && overBudget ? "Over budget" : undefined,
          })),
          {
            key: "more",
            label: "More",
            icon: Ellipsis,
            active: moreActive,
            activeClassName: FINANCE_ACCENT_CLASSES.slate.soft,
            onSelect: () => setMoreOpen(true),
          },
        ]}
      />
      <FinanceMoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
    </>
  );
}
