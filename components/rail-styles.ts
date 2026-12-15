import { cn } from "@/lib/utils";

// Shared look for every control on the module rails (health, finance).
// Collapsed: a 40px circle on tablet, 44px on desktop, labelled by its
// tooltip. Expanded: a full-width row with the icon and its label.
export const RAIL_BUTTON_SHARED =
  "relative flex shrink-0 items-center outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50";
export const RAIL_BUTTON_COLLAPSED = "size-10 justify-center rounded-full lg:size-11";
export const RAIL_BUTTON_EXPANDED = "h-10 w-full justify-start gap-3 rounded-xl px-3 text-sm font-medium lg:h-11";
export const RAIL_BUTTON_IDLE = "text-muted-foreground hover:bg-foreground/5 hover:text-foreground";

export function railButton(expanded: boolean, ...classes: (string | false | undefined)[]) {
  return cn(RAIL_BUTTON_SHARED, expanded ? RAIL_BUTTON_EXPANDED : RAIL_BUTTON_COLLAPSED, ...classes);
}

// The rail's own frame: a floating translucent card, 56px / 72px collapsed,
// 240px expanded.
export function railFrame(expanded: boolean, className?: string) {
  return cn(
    "flex-col gap-2 overflow-hidden rounded-2xl border border-border/70 bg-card/70 py-3 shadow-lg shadow-black/5 backdrop-blur-xl transition-[width] duration-200 ease-linear lg:py-4 dark:shadow-black/30",
    expanded ? "w-60 items-stretch px-2" : "w-14 items-center lg:w-[72px]",
    className,
  );
}
