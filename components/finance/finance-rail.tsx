"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wallet } from "lucide-react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useFinanceHomeHref, useFinanceNavHref } from "@/components/finance/use-finance-nav-href";
import { ModuleSwitchRail } from "@/components/module-switch-rail";
import {
  RailNavLink,
  RailSectionList,
  RailThemeButton,
  RailTooltip,
  useRailExpanded,
} from "@/components/rail-parts";
import { railFrame } from "@/components/rail-styles";
import {
  FINANCE_ACCENT_CLASSES,
  FINANCE_NAV_ITEMS,
  isFinanceNavItemActive,
  type FinanceNavItem,
} from "@/lib/finance/nav";
import { MODULE_ACCENTS } from "@/lib/modules";
import { cn } from "@/lib/utils";

function FinanceRailItem({
  item,
  pathname,
  href,
  badge,
}: {
  item: FinanceNavItem;
  pathname: string;
  href: string;
  badge?: string;
}) {
  return (
    <RailNavLink
      href={href}
      label={item.label}
      icon={item.icon}
      active={isFinanceNavItemActive(item, pathname)}
      accent={FINANCE_ACCENT_CLASSES[item.accent]}
      badge={badge}
    />
  );
}

const sectionItems = FINANCE_NAV_ITEMS.filter((item) => item.placement === "section");
const bottomItems = FINANCE_NAV_ITEMS.filter((item) => item.placement === "bottom");

// Floating rail for tablet and desktop (hidden below md; the phone dock takes
// over there). Same behaviour as the health rail: it opens and closes with
// the task tracker's sidebar state, and `data-state` lets the content card
// beside it (a CSS peer) move with it. Import and Settings sit at the bottom
// with the theme toggle and the module switch cluster.
export function FinanceRail({ className }: { className?: string }) {
  const pathname = usePathname();
  const hrefFor = useFinanceNavHref();
  const homeHref = useFinanceHomeHref();
  const expanded = useRailExpanded();
  const { overBudget } = useFinanceShell();

  return (
    <nav
      aria-label="Finance navigation"
      data-state={expanded ? "expanded" : "collapsed"}
      className={railFrame(expanded, className)}
    >
      <RailTooltip label="Finance Tracker">
        <Link
          href={homeHref}
          aria-label="Finance Tracker home"
          className={cn(
            "mb-2 flex shrink-0 items-center gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            expanded && "px-1",
          )}
        >
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md lg:size-11",
              MODULE_ACCENTS.finance.gradient,
            )}
          >
            <Wallet className="size-5" />
          </span>
          {expanded ? <span className="truncate font-semibold">Finance Tracker</span> : null}
        </Link>
      </RailTooltip>

      <RailSectionList>
        {sectionItems.map((item) => (
          <li key={item.key}>
            <FinanceRailItem item={item} pathname={pathname} href={hrefFor(item)} badge={item.key === "budgets" && overBudget ? "Over budget" : undefined} />
          </li>
        ))}
      </RailSectionList>

      <div className={cn("flex shrink-0 flex-col gap-1.5 lg:gap-2", expanded ? "items-stretch" : "items-center")}>
        {bottomItems.map((item) => (
          <FinanceRailItem key={item.key} item={item} pathname={pathname} href={hrefFor(item)} />
        ))}
        <RailThemeButton />
        <ModuleSwitchRail />
      </div>
    </nav>
  );
}
