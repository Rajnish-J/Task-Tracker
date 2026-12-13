"use client";

import { usePathname } from "next/navigation";
import { CalendarRange, ChartColumnBig, HeartPulse, MessagesSquare, PanelLeft, Settings } from "lucide-react";

import { FloatingDock, type DockItem } from "@/components/floating-dock";
import { useSpace } from "@/components/space-context";
import { useSidebar } from "@/components/ui/sidebar";

// The task tracker's floating dock for phones (hidden from md up, where the
// sidebar shows). The sidebar's top-level destinations, a one-tap jump to the
// health module, and "Menu", which opens the sidebar sheet for projects and
// sections.
const ACTIVE = "bg-primary/15 text-primary dark:bg-primary/25 dark:text-primary";

export function AppDock() {
  const pathname = usePathname();
  const { teamId, basePath } = useSpace();
  const { openMobile, setOpenMobile } = useSidebar();

  const items: DockItem[] = [
    {
      key: "dashboard",
      label: "Dashboard",
      icon: ChartColumnBig,
      href: `${basePath}/dashboard`,
      active: pathname === `${basePath}/dashboard`,
      activeClassName: ACTIVE,
    },
    {
      key: "timeline",
      label: "Timeline",
      icon: CalendarRange,
      href: `${basePath}/timeline`,
      active: pathname === `${basePath}/timeline`,
      activeClassName: ACTIVE,
    },
    // Chat is personal-only; a team gets its settings instead, as in the sidebar.
    teamId
      ? {
          key: "team-settings",
          label: "Team settings",
          icon: Settings,
          href: `${basePath}/settings`,
          active: pathname === `${basePath}/settings`,
          activeClassName: ACTIVE,
        }
      : {
          key: "chat",
          label: "Chat",
          icon: MessagesSquare,
          href: "/chat",
          active: pathname.startsWith("/chat"),
          activeClassName: ACTIVE,
        },
    // The other module, so it is never the active tile.
    { key: "health", label: "Health Tracker", icon: HeartPulse, href: "/health" },
    {
      key: "menu",
      label: "Menu",
      icon: PanelLeft,
      onSelect: () => setOpenMobile(true),
      active: openMobile,
      activeClassName: ACTIVE,
    },
  ];

  return <FloatingDock label="Task tracker navigation" items={items} />;
}
