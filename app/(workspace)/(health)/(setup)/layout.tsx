import type { Metadata } from "next";
import Link from "next/link";
import { HeartPulse, LayoutDashboard } from "lucide-react";

import { PreferencesBoot } from "@/components/preferences-boot";
import { GlowBackdrop } from "@/components/glow-backdrop";
import { HealthProfileChip } from "@/components/health/health-profile-chip";
import { HealthShellProvider } from "@/components/health/health-shell-context";
import { requireHealthSession } from "@/lib/health/session";
import { ScrollArea } from "@/components/ui/scroll-area";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Health Tracker", template: "%s · Health Tracker" },
};

// First-run frame: no rail (every destination would bounce back here until
// the profile exists), just the health canvas, the way back to the task
// tracker and the account menu.
export default async function HealthSetupLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireHealthSession();

  return (
    <PreferencesBoot>
      <HealthShellProvider
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }}
        unreadCount={0}
      >
        <div className="relative isolate flex min-h-svh flex-1 flex-col bg-background">
          <GlowBackdrop tone="health" />
          {/* Same full-screen floating card as the (app) shell, without the rail. */}
          <div className="flex flex-1 flex-col md:fixed md:inset-4 md:overflow-hidden md:rounded-2xl md:border md:border-border/70 md:bg-background/80 md:shadow-lg md:shadow-black/5 md:backdrop-blur-xl dark:md:shadow-black/30">
            <header className="flex w-full shrink-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-3 md:px-8">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25">
                  <HeartPulse className="size-5" />
                </span>
                <span className="font-semibold tracking-tight">Health Tracker</span>
              </div>
              <div className="flex items-center gap-1">
                <Link
                  href="/"
                  className="flex h-9 items-center gap-2 rounded-full px-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <LayoutDashboard className="size-4" />
                  <span className="hidden sm:inline">Back to Task Tracker</span>
                  <span className="sr-only sm:hidden">Back to Task Tracker</span>
                </Link>
                <HealthProfileChip side="bottom" align="end" />
              </div>
            </header>
            {/* The wizard keeps a readable form width, centred in the card. */}
            <ScrollArea className="min-h-0 w-full flex-1">
              <main className="w-full px-4 pb-10 pt-6 md:px-8 md:pt-10">
                <div className="mx-auto w-full max-w-4xl">{children}</div>
              </main>
            </ScrollArea>
          </div>
        </div>
      </HealthShellProvider>
    </PreferencesBoot>
  );
}
