"use client";

import Link from "next/link";

import { FinanceAddButton } from "@/components/finance/finance-add-button";
import { FinanceMonthCanonicalizer, FinanceMonthPicker } from "@/components/finance/finance-month-picker";
import { FinanceProfileChip } from "@/components/finance/finance-profile-chip";
import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useFinanceHomeHref } from "@/components/finance/use-finance-nav-href";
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

// Shared header for every finance page: breadcrumb `Finance / <Page>`, the
// page's single <h1>, a one-line description, the month picker on
// month-scoped pages, an actions slot, the global "+ Add", notifications and
// the account menu. Modelled on HealthHeader; the breadcrumb is rendered here
// because the finance shell has no SiteHeader.
export function FinanceHeader({
  title,
  description,
  breadcrumb,
  monthScoped = false,
  showAdd = true,
  actions,
}: {
  title: string;
  description?: string;
  // Breadcrumb label when it differs from the title, and a parent link for
  // pages nested below a section (e.g. Settings / Categories).
  breadcrumb?: { label?: string; parent?: { label: string; href: string } };
  monthScoped?: boolean;
  showAdd?: boolean;
  actions?: React.ReactNode;
}) {
  const { unreadCount } = useFinanceShell();
  const homeHref = useFinanceHomeHref();
  const hasControls = monthScoped || actions || showAdd;

  return (
    <header className="mb-6 flex flex-col gap-4">
      <FinanceMonthCanonicalizer />
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {/* Opens and closes the rail (Ctrl/⌘+B works too). Phones use the dock. */}
            <SidebarTrigger className="-ml-1 hidden text-foreground md:inline-flex print:hidden" />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink render={<Link href={homeHref} />}>Finance</BreadcrumbLink>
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
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>

        {/* Below lg the controls wrap onto their own full-width row; on lg
            they sit between the title and the account controls. */}
        {hasControls ? (
          <div className="order-3 flex w-full flex-wrap items-center gap-2 lg:order-2 lg:w-auto lg:self-end print:hidden">
            {monthScoped ? <FinanceMonthPicker /> : null}
            {actions}
            {showAdd ? <FinanceAddButton /> : null}
          </div>
        ) : null}

        <div className="order-2 flex shrink-0 items-center gap-1 lg:order-3 print:hidden">
          <HeaderNotificationBell unreadCount={unreadCount} />
          <FinanceProfileChip side="bottom" align="end" />
        </div>
      </div>
    </header>
  );
}
