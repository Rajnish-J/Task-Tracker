import type { LucideIcon } from "lucide-react-native";

import { HeartPulse, LayoutDashboard, Wallet } from "~/theme/icons";
import type { ModuleKey } from "~/theme/tokens";

// The same three modules, in the same order, as the web's lib/modules.ts (that file
// imports lucide-react, so the list is repeated here for React Native).
export const MODULES: { key: ModuleKey; label: string; href: "/tasks" | "/health" | "/finance"; icon: LucideIcon }[] = [
  { key: "tasks", label: "Task Tracker", href: "/tasks", icon: LayoutDashboard },
  { key: "health", label: "Health Tracker", href: "/health", icon: HeartPulse },
  { key: "finance", label: "Finance Tracker", href: "/finance", icon: Wallet },
];

export const moduleFromPath = (pathname: string): ModuleKey =>
  MODULES.find((m) => pathname === m.href || pathname.startsWith(`${m.href}/`))?.key ?? "tasks";
