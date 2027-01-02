import { ChatWidget } from "@/components/chat/chat-widget";
import { GlowBackdrop } from "@/components/glow-backdrop";
import { HealthBottomNav } from "@/components/health/health-bottom-nav";
import { HealthRail } from "@/components/health/health-rail";
import { HealthShellProvider, type HealthShellUser } from "@/components/health/health-shell-context";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarProvider } from "@/components/ui/sidebar";

// The health module's frame: floating rail (md+), a full-width floating
// content card (md+) and the floating dock on phones. Independent of the task
// tracker shell (no AppSidebar or SpaceProvider), but it shares the chat
// widget and the task tracker's SidebarProvider, so the rail opens and closes the same
// way: the header toggle, Ctrl/⌘+B, and the same remembered state.
export function HealthShell({
  user,
  unreadCount,
  today,
  defaultRailOpen = true,
  children,
}: {
  user: HealthShellUser;
  unreadCount: number;
  // The user's calendar date (getHealthToday), for the day navigator.
  today?: string;
  // The saved sidebar state (the `sidebar_state` cookie), so a reload keeps it.
  defaultRailOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <HealthShellProvider user={user} unreadCount={unreadCount} today={today}>
      <SidebarProvider defaultOpen={defaultRailOpen} className="relative isolate flex-col bg-background">
        <GlowBackdrop tone="health" />
        <HealthRail className="peer fixed left-4 top-4 z-40 hidden h-[calc(100svh-2rem)] md:flex" />
        {/* From md up the page is a floating card like the task tracker's
            SidebarInset: 16px from the top, right and bottom, and 16px past
            the rail (16px inset + 56px / 72px collapsed rail, or 240px open,
            + 16px gap). It follows the rail's data-state as a CSS peer. The
            card is clamped to the viewport and scrolls inside; below md the
            document scrolls under the floating dock, edge to edge. */}
        <div className="flex flex-1 flex-col transition-[left] duration-200 ease-linear md:fixed md:inset-y-4 md:right-4 md:left-[5.5rem] md:peer-data-[state=expanded]:left-[17rem] md:overflow-hidden md:rounded-2xl md:border md:border-border/70 md:bg-background/80 md:shadow-lg md:shadow-black/5 md:backdrop-blur-xl lg:left-[6.5rem] lg:peer-data-[state=expanded]:left-[17rem] dark:md:shadow-black/30">
          {/* The task tracker's ScrollArea, as on the boards. Below md it has no
              bounded height, so it simply grows and the document scrolls. */}
          <ScrollArea className="min-h-0 w-full flex-1">
            {/* Below md the last content can scroll clear of the dock. */}
            <main className="w-full px-4 pt-6 pb-[calc(var(--dock-clearance)+0.5rem)] md:px-8 md:pt-7 md:pb-8">{children}</main>
          </ScrollArea>
        </div>
        <HealthBottomNav />
        <ChatWidget />
      </SidebarProvider>
    </HealthShellProvider>
  );
}
