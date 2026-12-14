"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";

import { useFinanceNavHref } from "@/components/finance/use-finance-nav-href";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  FINANCE_ACCENT_CLASSES,
  FINANCE_MORE_KEYS,
  getFinanceNavItem,
  isFinanceNavItemActive,
} from "@/lib/finance/nav";
import { otherModules } from "@/lib/modules";
import { cn } from "@/lib/utils";

const moreItems = FINANCE_MORE_KEYS.map(getFinanceNavItem);
const switchModules = otherModules("finance");

const ROW =
  "flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/50";

// The phone dock's "More": the finance pages that don't fit in the dock as
// large rows, then the other modules. It sits above the dock (z-50 vs z-40)
// and closes as soon as a row is chosen.
export function FinanceMoreSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname();
  const hrefFor = useFinanceNavHref();
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85svh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
        <SheetHeader className="pb-0">
          <SheetTitle>More</SheetTitle>
          <SheetDescription className="sr-only">Other finance pages and modules</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[70svh]">
          <nav aria-label="More finance pages" className="flex flex-col gap-4 px-2 pb-4">
            <ul className="flex flex-col gap-1">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const active = isFinanceNavItemActive(item, pathname);
                return (
                  <li key={item.key}>
                    <Link
                      href={hrefFor(item)}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className={cn(ROW, active && "bg-foreground/5")}
                    >
                      <span
                        className={cn(
                          "flex size-10 shrink-0 items-center justify-center rounded-xl",
                          FINANCE_ACCENT_CLASSES[item.accent].soft,
                        )}
                      >
                        <Icon className="size-5" />
                      </span>
                      <span className="grid min-w-0 flex-1">
                        <span className="truncate font-medium">{item.label}</span>
                        <span className="truncate text-xs text-muted-foreground">{item.description}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="flex flex-col gap-1">
              <p className="px-3 text-xs font-medium text-muted-foreground">Switch module</p>
              <ul className="flex flex-col gap-1">
                {switchModules.map((module) => {
                  const Icon = module.icon;
                  return (
                    <li key={module.key}>
                      <Link href={module.href} onClick={close} className={ROW}>
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5 text-muted-foreground">
                          <Icon className="size-5" />
                        </span>
                        <span className="flex-1 truncate font-medium">{module.label}</span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </nav>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
