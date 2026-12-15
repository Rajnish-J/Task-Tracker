import { HeartPulse, LayoutDashboard, Wallet, type LucideIcon } from "lucide-react";

// The app's modules, in switcher order. Every module switch (the task
// tracker's space switcher, the rail clusters, the account menu and the
// finance More sheet) reads this list, so adding a module is one entry here
// plus its accents below.
export const MODULES = [
  {
    key: "tasks",
    label: "Task Tracker",
    href: "/",
    icon: LayoutDashboard,
    tone: "tasks",
    chip: "Task tracker",
  },
  {
    key: "health",
    label: "Health Tracker",
    href: "/health",
    icon: HeartPulse,
    tone: "health",
    chip: "Health tracker",
  },
  {
    key: "finance",
    label: "Finance Tracker",
    href: "/finance",
    icon: Wallet,
    tone: "finance",
    chip: "Finance tracker",
  },
] as const satisfies readonly {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  tone: string;
  chip: string;
}[];

export type AppModule = (typeof MODULES)[number];
export type ModuleKey = AppModule["key"];

// Full class strings per module so Tailwind sees them.
// - gradient: the logo tile (rail, setup frame)
// - ring: the account menu trigger while its menu is open
// - chipBg / chipText: the "current module" chip in the account menu
export const MODULE_ACCENTS: Record<ModuleKey, { gradient: string; ring: string; chipBg: string; chipText: string }> = {
  // Indigo / sky: the task tracker uses the theme's primary (indigo).
  tasks: {
    gradient: "bg-gradient-to-br from-indigo-500 to-sky-500 shadow-indigo-500/25",
    ring: "data-[popup-open]:ring-3 data-[popup-open]:ring-primary/30",
    chipBg: "bg-primary/15",
    chipText: "text-primary",
  },
  health: {
    gradient: "bg-gradient-to-br from-emerald-500 to-teal-500 shadow-emerald-500/25",
    ring: "data-[popup-open]:ring-3 data-[popup-open]:ring-emerald-500/30",
    chipBg: "bg-emerald-500/15 dark:bg-emerald-400/15",
    chipText: "text-emerald-700 dark:text-emerald-300",
  },
  // Amber / orange, pending "Finance look and feel" (#96).
  finance: {
    gradient: "bg-gradient-to-br from-amber-500 to-orange-500 shadow-amber-500/25",
    ring: "data-[popup-open]:ring-3 data-[popup-open]:ring-amber-500/30",
    chipBg: "bg-amber-500/15 dark:bg-amber-400/15",
    chipText: "text-amber-700 dark:text-amber-300",
  },
};

// Whether `pathname` is `root` or nested under it, on a segment boundary:
// "/finance" and "/finance/months" match "/finance", "/financer" does not.
function isUnder(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

// The module a path belongs to. Everything outside /health and /finance is
// the task tracker (its routes have no common prefix).
export function getActiveModule(pathname: string | null | undefined): ModuleKey {
  if (!pathname) return "tasks";
  if (isUnder(pathname, "/health")) return "health";
  if (isUnder(pathname, "/finance")) return "finance";
  return "tasks";
}

export function getModule(key: ModuleKey): AppModule {
  return MODULES.find((module) => module.key === key) ?? MODULES[0];
}

// Every module except the active one, in MODULES order.
export function otherModules(active: ModuleKey): AppModule[] {
  return MODULES.filter((module) => module.key !== active);
}
