import { GlowBackdrop } from "@/components/glow-backdrop";
import { HealthBottomNav } from "@/components/health/health-bottom-nav";
import { HealthRail } from "@/components/health/health-rail";
import { HealthShellProvider, type HealthShellUser } from "@/components/health/health-shell-context";

// The health module's frame: floating rail (md+), centred content column and
// the phone bottom bar. Deliberately independent of the task tracker shell —
// no AppSidebar, SidebarProvider, SpaceProvider or chat widget. The document
// itself scrolls; the rail and bottom bar are fixed.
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
        {/* 16px inset + rail (56px / 72px) + 16px gap. */}
        <div className="flex flex-1 flex-col md:pl-[5.5rem] lg:pl-[6.5rem]">
          <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-24 pt-6 md:px-6 md:pb-6">
            {children}
          </main>
          {/* Extra room for the iPhone home indicator under the bottom bar. */}
          <div aria-hidden className="md:hidden" style={{ height: "env(safe-area-inset-bottom, 0px)" }} />
        </div>
        <HealthBottomNav />
      </div>
    </HealthShellProvider>
  );
}
