import {
  ArrowLeftRight,
  CalendarRange,
  ChartColumn,
  FileUp,
  Landmark,
  LayoutGrid,
  MessageCircle,
  Repeat,
  Settings,
  Target,
  type LucideIcon,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Accents (pending "Finance look and feel", #96)
// ---------------------------------------------------------------------------

export type FinanceAccent = "amber" | "sky" | "violet" | "emerald" | "rose" | "teal" | "indigo" | "slate";

// Full class strings (never built by interpolation) so Tailwind can see them.
//   soft  — filled background + text for an active button or icon tile
//   solid — solid fill for the rail's accent bar
export const FINANCE_ACCENT_CLASSES: Record<FinanceAccent, { soft: string; solid: string }> = {
  amber: {
    soft: "bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400",
    solid: "bg-amber-500 dark:bg-amber-400",
  },
  sky: {
    soft: "bg-sky-500/15 text-sky-600 dark:bg-sky-400/15 dark:text-sky-400",
    solid: "bg-sky-500 dark:bg-sky-400",
  },
  violet: {
    soft: "bg-violet-500/15 text-violet-600 dark:bg-violet-400/15 dark:text-violet-400",
    solid: "bg-violet-500 dark:bg-violet-400",
  },
  emerald: {
    soft: "bg-emerald-500/15 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-400",
    solid: "bg-emerald-500 dark:bg-emerald-400",
  },
  rose: {
    soft: "bg-rose-500/15 text-rose-600 dark:bg-rose-400/15 dark:text-rose-400",
    solid: "bg-rose-500 dark:bg-rose-400",
  },
  teal: {
    soft: "bg-teal-500/15 text-teal-600 dark:bg-teal-400/15 dark:text-teal-400",
    solid: "bg-teal-500 dark:bg-teal-400",
  },
  indigo: {
    soft: "bg-indigo-500/15 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-400",
    solid: "bg-indigo-500 dark:bg-indigo-400",
  },
  slate: {
    soft: "bg-slate-500/15 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300",
    solid: "bg-slate-500 dark:bg-slate-400",
  },
};

// ---------------------------------------------------------------------------
// Navigation (rail, phone dock, More sheet)
// ---------------------------------------------------------------------------

export type FinanceNavKey =
  | "overview"
  | "transactions"
  | "months"
  | "accounts"
  | "budgets"
  | "recurring"
  | "reports"
  | "chat"
  | "import"
  | "settings";

export type FinanceNavItem = {
  key: FinanceNavKey;
  label: string;
  // One line for the phone More sheet.
  description: string;
  href: string;
  icon: LucideIcon;
  accent: FinanceAccent;
  // "section": the rail's main list; "bottom": pinned with the theme toggle.
  placement: "section" | "bottom";
  // Pages with a month picker; rail and dock links to them carry ?month=.
  monthScoped: boolean;
};

export const FINANCE_NAV_ITEMS: readonly FinanceNavItem[] = [
  {
    key: "overview",
    label: "Overview",
    description: "This month at a glance",
    href: "/finance",
    icon: LayoutGrid,
    accent: "amber",
    placement: "section",
    monthScoped: true,
  },
  {
    key: "transactions",
    label: "Transactions",
    description: "Every income, expense and transfer",
    href: "/finance/transactions",
    icon: ArrowLeftRight,
    accent: "sky",
    placement: "section",
    monthScoped: true,
  },
  {
    key: "months",
    label: "Months",
    description: "The month-to-month carry-forward chain",
    href: "/finance/months",
    icon: CalendarRange,
    accent: "violet",
    placement: "section",
    monthScoped: false,
  },
  {
    key: "accounts",
    label: "Accounts",
    description: "Balances per bank, card and wallet",
    href: "/finance/accounts",
    icon: Landmark,
    accent: "emerald",
    placement: "section",
    monthScoped: false,
  },
  {
    key: "budgets",
    label: "Budgets",
    description: "Monthly limits against actual spend",
    href: "/finance/budgets",
    icon: Target,
    accent: "rose",
    placement: "section",
    monthScoped: true,
  },
  {
    key: "recurring",
    label: "Recurring",
    description: "Salary, rent, EMIs and subscriptions",
    href: "/finance/recurring",
    icon: Repeat,
    accent: "teal",
    placement: "section",
    monthScoped: true,
  },
  {
    key: "reports",
    label: "Reports",
    description: "Trends, categories and comparisons",
    href: "/finance/reports",
    icon: ChartColumn,
    accent: "indigo",
    placement: "section",
    monthScoped: false,
  },
  {
    key: "chat",
    label: "Chat",
    description: "Ask about your money, or add and edit it",
    href: "/finance/chat",
    icon: MessageCircle,
    accent: "amber",
    placement: "section",
    monthScoped: false,
  },
  {
    key: "import",
    label: "Import",
    description: "Bring in your Excel workbook",
    href: "/finance/import",
    icon: FileUp,
    accent: "slate",
    placement: "bottom",
    monthScoped: false,
  },
  {
    key: "settings",
    label: "Settings",
    description: "Categories, preferences and export",
    href: "/finance/settings",
    icon: Settings,
    accent: "slate",
    placement: "bottom",
    monthScoped: false,
  },
];

export function getFinanceNavItem(key: FinanceNavKey): FinanceNavItem {
  const item = FINANCE_NAV_ITEMS.find((candidate) => candidate.key === key);
  if (!item) throw new Error(`Unknown finance nav item: ${key}`);
  return item;
}

// Overview matches /finance exactly; every other item matches itself and
// anything nested under it, on a segment boundary.
export function isFinanceNavItemActive(item: FinanceNavItem, pathname: string | null): boolean {
  if (!pathname) return false;
  if (item.href === "/finance") return pathname === "/finance";
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

// Phone dock: the four most-used destinations and the chat; the rest live in More.
export const FINANCE_DOCK_KEYS = ["overview", "transactions", "months", "budgets", "chat"] as const satisfies readonly FinanceNavKey[];
export const FINANCE_MORE_KEYS = ["accounts", "recurring", "reports", "import", "settings"] as const satisfies readonly FinanceNavKey[];
