import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { LayoutDashboard, Wallet } from "lucide-react";

import { PreferencesBoot } from "@/components/preferences-boot";
import { FinanceProfileChip } from "@/components/finance/finance-profile-chip";
import { FinanceShellProvider } from "@/components/finance/finance-shell-context";
import { GlowBackdrop } from "@/components/glow-backdrop";
import { ScrollArea } from "@/components/ui/scroll-area";
import { requireFinanceSession } from "@/lib/finance/session";
import { getFinanceToday } from "@/lib/finance/today";
import { MODULE_ACCENTS } from "@/lib/modules";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Finance Tracker", template: "%s · Finance Tracker" },
};

export const viewport: Viewport = { viewportFit: "cover" };

// First-run frame: no rail (every destination would bounce back here once
// setup is required), just the finance canvas, the way back to the task
// tracker and the account menu. Checks auth only.
export default async function FinanceSetupLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireFinanceSession("/finance/setup");
  const today = await getFinanceToday();

  return (
    <PreferencesBoot>
      <FinanceShellProvider
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }}
        unreadCount={0}
        today={today}
        overBudget={false}
      >
        <div className="relative isolate flex min-h-svh flex-1 flex-col bg-background">
          <GlowBackdrop tone="finance" />
          {/* Same full-screen floating card as the (app) shell, without the rail. */}
          <div className="flex flex-1 flex-col md:fixed md:inset-4 md:overflow-hidden md:rounded-2xl md:border md:border-border/70 md:bg-background/80 md:shadow-lg md:shadow-black/5 md:backdrop-blur-xl dark:md:shadow-black/30">
            <header className="flex w-full shrink-0 items-center justify-between gap-3 border-b border-border/60 px-4 py-3 md:px-8">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl text-white shadow-md",
                    MODULE_ACCENTS.finance.gradient,
                  )}
                >
                  <Wallet className="size-5" />
                </span>
                <span className="font-semibold tracking-tight">Finance Tracker</span>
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
                <FinanceProfileChip side="bottom" align="end" />
              </div>
            </header>
            <ScrollArea className="min-h-0 w-full flex-1">
              <main className="w-full px-4 pb-10 pt-6 md:px-8 md:pt-10">
                <div className="mx-auto w-full max-w-4xl">{children}</div>
              </main>
            </ScrollArea>
          </div>
        </div>
      </FinanceShellProvider>
    </PreferencesBoot>
  );
}
