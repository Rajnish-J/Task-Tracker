"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ellipsis } from "lucide-react";

import { useHealthNavHref } from "@/components/health/health-rail";
import {
  HEALTH_ACCENT_CLASSES,
  HEALTH_NAV_ITEMS,
  isHealthNavItemActive,
} from "@/lib/health/metrics";
import { cn } from "@/lib/utils";

// Fixed bottom bar for phones (hidden from md up, where the rail shows). The
// five main destinations plus "More", which holds settings. z-40 keeps it
// under dialog/sheet overlays (z-50).
export function HealthBottomNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const hrefFor = useHealthNavHref();
  const items = HEALTH_NAV_ITEMS.map((item) =>
    item.key === "settings" ? { ...item, label: "More", icon: Ellipsis } : item,
  );

  return (
    <nav
      aria-label="Health navigation"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/85 backdrop-blur-xl md:hidden",
        className,
      )}
      // Unsupported env() drops the declaration, leaving no extra padding.
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-6">
        {items.map((item) => {
          const active = isHealthNavItemActive(item, pathname);
          const Icon = item.icon;
          return (
            <li key={item.key} className="flex">
              <Link
                href={hrefFor(item)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground outline-none focus-visible:bg-foreground/5",
                  active && "text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-11 items-center justify-center rounded-full transition-colors",
                    active && HEALTH_ACCENT_CLASSES[item.accent].soft,
                  )}
                >
                  <Icon className="size-5" />
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
