"use client";

import Link from "next/link";

import { HealthMetricTabs } from "@/components/health/health-metric-tabs";
import { HealthProfileChip } from "@/components/health/health-profile-chip";
import { HealthDayNavigator, HealthRangeCanonicalizer, HealthRangeFilter } from "@/components/health/health-range-filter";
import { useHealthHomeHref } from "@/components/health/health-rail";
import { useHealthShell } from "@/components/health/health-shell-context";
import { HeaderNotificationBell } from "@/components/header-notification-bell";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { HealthTabGroup } from "@/lib/health/metrics";

// Shared header for every health page: breadcrumb, the page's single <h1>, a
// one-line description, the date-range filter, an actions slot (the spec 9
// "+ Add" button), notifications and the account menu. Nutrition and activity pages add their metric tabs.
//
// The breadcrumb is rendered here rather than published to SiteHeader: the
// health shell has no SiteHeader / HeaderSlotsProvider.
export function HealthHeader({
  title,
  description,
  breadcrumb,
  tabs,
  showRange = true,
  actions,
}: {
  title: string;
  description?: string;
  // Breadcrumb label when it differs from the title. Pass a parent link for
  // pages nested below a section (e.g. Settings / Food catalog).
  breadcrumb?: { label: string; parent?: { label: string; href: string } };
  tabs?: HealthTabGroup;
  showRange?: boolean;
  actions?: React.ReactNode;
}) {
  const { unreadCount } = useHealthShell();
  const homeHref = useHealthHomeHref();

  return (
    <header className="mb-6 flex flex-col gap-4">
      <HealthRangeCanonicalizer />
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {/* Opens and closes the rail, like the task tracker's header
                toggle (Ctrl/⌘+B works too). Phones use the dock instead. */}
            <SidebarTrigger className="-ml-1 hidden text-foreground md:inline-flex" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href={homeHref} />}>Health</BreadcrumbLink>
                </BreadcrumbItem>
                {breadcrumb?.parent ? (
                  <>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbLink render={<Link href={breadcrumb.parent.href} />}>
                        {breadcrumb.parent.label}
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                  </>
                ) : null}
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{breadcrumb?.label ?? title}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <h1 className="mt-1.5 truncate text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>

        {/* Below lg the controls wrap onto their own full-width row; on lg
            they sit between the title and the account controls. */}
        {showRange || actions ? (
          <div className="order-3 flex w-full flex-wrap items-center gap-2 lg:order-2 lg:w-auto lg:self-end">
            {showRange ? (
              <>
                <HealthDayNavigator />
                <HealthRangeFilter />
              </>
            ) : null}
            {actions}
          </div>
        ) : null}

        <div className="order-2 flex shrink-0 items-center gap-1 lg:order-3">
          <HeaderNotificationBell unreadCount={unreadCount} />
          <HealthProfileChip side="bottom" align="end" />
        </div>
      </div>

      {tabs ? <HealthMetricTabs group={tabs} /> : null}
    </header>
  );
}
