import { GlowBackdrop } from "@/components/glow-backdrop";
import { HealthBottomNav } from "@/components/health/health-bottom-nav";
import { HealthRail } from "@/components/health/health-rail";
import { HealthShellProvider, type HealthShellUser } from "@/components/health/health-shell-context";
import { ScrollArea } from "@/components/ui/scroll-area";

// The health module's frame: floating rail (md+), a full-width floating
// content card (md+) and the phone bottom bar. Deliberately independent of the task tracker shell —
// no AppSidebar, SidebarProvider, SpaceProvider or chat widget.
export function HealthShell({
  user,
  unreadCount,
  children,
}: {
  user: HealthShellUser;
  unreadCount: number;
  children: React.ReactNode;
}) {
  return (
    <HealthShellProvider user={user} unreadCount={unreadCount}>
      <div className="relative isolate flex min-h-svh flex-1 flex-col bg-background">
        <GlowBackdrop tone="health" />
        <HealthRail className="fixed left-4 top-4 z-40 hidden h-[calc(100svh-2rem)] md:flex" />
        {/* From md up the page is a floating card like the task tracker's
            SidebarInset: 16px from the top, right and bottom, and 16px past
            the rail (16px inset + 56px / 72px rail + 16px gap). The card is
            clamped to the viewport and scrolls inside; below md the document
            scrolls and the bottom bar is fixed. */}
        <div className="flex flex-1 flex-col md:fixed md:inset-y-4 md:right-4 md:left-[5.5rem] md:overflow-hidden md:rounded-2xl md:border md:border-border/70 md:bg-background/80 md:shadow-lg md:shadow-black/5 md:backdrop-blur-xl lg:left-[6.5rem] dark:md:shadow-black/30">
          {/* The task tracker's ScrollArea, as on the boards. Below md it has no
              bounded height, so it simply grows and the document scrolls. */}
          <ScrollArea className="min-h-0 w-full flex-1">
            <main className="w-full px-4 pb-24 pt-6 md:px-8 md:pb-8 md:pt-7">{children}</main>
          </ScrollArea>
          {/* Extra room for the iPhone home indicator under the bottom bar. */}
          <div aria-hidden className="md:hidden" style={{ height: "env(safe-area-inset-bottom, 0px)" }} />
        </div>
        <HealthBottomNav />
      </div>
    </HealthShellProvider>
  );
}
