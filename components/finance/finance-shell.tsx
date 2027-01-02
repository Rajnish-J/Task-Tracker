import { ChatWidget } from "@/components/chat/chat-widget";
import { FinanceBottomNav } from "@/components/finance/finance-bottom-nav";
import { FinanceRail } from "@/components/finance/finance-rail";
import { FinanceShellProvider, type FinanceShellUser } from "@/components/finance/finance-shell-context";
import { RuleDialogProvider } from "@/components/finance/recurring/rule-dialog-provider";
import { TransactionDialogProvider } from "@/components/finance/transaction-dialog-provider";
import { GlowBackdrop } from "@/components/glow-backdrop";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarProvider } from "@/components/ui/sidebar";
import type { TransactionFormData } from "@/lib/finance/transaction-form";

// The finance module's frame, one-to-one with HealthShell: floating rail
// (md+), a full-width floating content card (md+) and the floating dock on
// phones, over an amber glow. Independent of the task tracker shell (no
// AppSidebar or SpaceProvider); it shares the chat widget and borrows the UI
// SidebarProvider so the rail opens and closes like the other modules (the
// header toggle, Ctrl/⌘+B and the same remembered state).
export function FinanceShell({
  user,
  unreadCount,
  today,
  overBudget,
  formData,
  defaultRailOpen = true,
  children,
}: {
  user: FinanceShellUser;
  unreadCount: number;
  today: string;
  overBudget: boolean;
  // What the add / edit transaction dialog offers (accounts, categories, …).
  formData: TransactionFormData;
  // The saved sidebar state (the `sidebar_state` cookie), so a reload keeps it.
  defaultRailOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <FinanceShellProvider user={user} unreadCount={unreadCount} today={today} overBudget={overBudget}>
      <TransactionDialogProvider data={formData}>
      <RuleDialogProvider>
      <SidebarProvider defaultOpen={defaultRailOpen} className="relative isolate flex-col bg-background">
        <GlowBackdrop tone="finance" />
        <FinanceRail className="peer fixed left-4 top-4 z-40 hidden h-[calc(100svh-2rem)] md:flex print:hidden" />
        {/* From md up the page is a floating card: 16px from the top, right
            and bottom, and 16px past the rail (56px / 72px collapsed, 240px
            open). It follows the rail's data-state as a CSS peer, is clamped
            to the viewport and scrolls inside; below md the document scrolls
            under the floating dock, edge to edge. */}
        <div className="flex flex-1 flex-col transition-[left] duration-200 ease-linear md:fixed md:inset-y-4 md:right-4 md:left-[5.5rem] md:peer-data-[state=expanded]:left-[17rem] md:overflow-hidden md:rounded-2xl md:border md:border-border/70 md:bg-background/80 md:shadow-lg md:shadow-black/5 md:backdrop-blur-xl lg:left-[6.5rem] lg:peer-data-[state=expanded]:left-[17rem] dark:md:shadow-black/30 print:static print:overflow-visible print:rounded-none print:border-0 print:bg-transparent print:shadow-none">
          <ScrollArea className="min-h-0 w-full flex-1">
            {/* Below md the last content can scroll clear of the dock. */}
            <main className="w-full px-4 pt-6 pb-[calc(var(--dock-clearance)+0.5rem)] md:px-8 md:pt-7 md:pb-8">{children}</main>
          </ScrollArea>
        </div>
        <FinanceBottomNav className="print:hidden" />
        <ChatWidget />
      </SidebarProvider>
      </RuleDialogProvider>
      </TransactionDialogProvider>
    </FinanceShellProvider>
  );
}
