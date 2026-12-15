"use client";

import * as React from "react";
import Link from "next/link";
import { MoonStar, SunMedium, type LucideIcon } from "lucide-react";

import { RAIL_BUTTON_IDLE, railButton } from "@/components/rail-styles";
import { useTheme } from "@/components/theme-provider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Building blocks shared by the health and finance rails.

// Whether the rail shows labels: the task tracker's sidebar state (the same
// cookie, Ctrl/⌘+B shortcut and header toggle), on tablet and desktop.
export function useRailExpanded(): boolean {
  return useSidebar().state === "expanded";
}

// Collapsed controls show their label in a tooltip; expanded ones show it
// inline, so the tooltip would only repeat it.
export function RailTooltip({ label, children }: { label: string; children: React.ReactElement }) {
  const expanded = useRailExpanded();
  if (expanded) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="right" sideOffset={14}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

// A destination on the rail: tooltip, aria-current and the animated accent
// bar flush with the rail's inner left edge.
export function RailNavLink({
  href,
  label,
  icon: Icon,
  active,
  accent,
  badge,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  accent: { soft: string; solid: string };
  // A dot on the icon, with this as its spoken meaning ("Over budget").
  badge?: string;
}) {
  const expanded = useRailExpanded();

  return (
    <RailTooltip label={label}>
      <Link
        href={href}
        aria-label={expanded ? undefined : label}
        aria-current={active ? "page" : undefined}
        className={railButton(expanded, active ? accent.soft : RAIL_BUTTON_IDLE)}
      >
        <span
          aria-hidden
          className={cn(
            "absolute -left-[7px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-all duration-200 ease-out motion-reduce:transition-none",
            !expanded && "lg:-left-[13px]",
            accent.solid,
            active ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0",
          )}
        />
        <span className="relative flex shrink-0">
          <Icon className="size-5" />
          {badge ? (
            <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-rose-500 ring-2 ring-background dark:bg-rose-400" />
          ) : null}
        </span>
        {badge ? <span className="sr-only">{badge}</span> : null}
        {expanded ? <span className="truncate">{label}</span> : null}
      </Link>
    </RailTooltip>
  );
}

// The rail's section list. On short viewports it scrolls inside a ScrollArea
// so the bottom controls stay pinned. The area spans the rail's full width
// (expanded: past its 8px padding) so the accent bars and focus rings, which
// sit just outside each button, aren't clipped.
export function RailSectionList({ children }: { children: React.ReactNode }) {
  const expanded = useRailExpanded();
  return (
    <ScrollArea className={cn("min-h-0 flex-1 self-stretch", expanded && "-mx-2")}>
      <ul
        className={cn(
          "flex flex-col gap-1.5 py-1 lg:gap-2",
          expanded ? "items-stretch px-2" : "items-center",
        )}
      >
        {children}
      </ul>
    </ScrollArea>
  );
}

export function RailThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    // Mount flag to avoid a hydration mismatch between the SSR default and
    // the client-resolved theme (same pattern as mode-toggle.tsx).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const expanded = useRailExpanded();
  const isDark = mounted && resolvedTheme === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <RailTooltip label={label}>
      <button
        type="button"
        aria-label={label}
        onClick={() => setTheme(isDark ? "light" : "dark")}
        className={railButton(expanded, RAIL_BUTTON_IDLE)}
      >
        {isDark ? <MoonStar className="size-5 shrink-0" /> : <SunMedium className="size-5 shrink-0" />}
        {expanded ? <span className="truncate">{isDark ? "Dark theme" : "Light theme"}</span> : null}
      </button>
    </RailTooltip>
  );
}
