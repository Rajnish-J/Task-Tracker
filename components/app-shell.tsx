import type { AccountMenuUser } from "@/components/account-menu";
import { AppDock } from "@/components/app-dock";
import { AppSidebar } from "@/components/app-sidebar";
import { ChatWidget } from "@/components/chat/chat-widget";
import { GlowBackdrop } from "@/components/glow-backdrop";
import { HeaderSlotsProvider } from "@/components/header-slots";
import { SiteHeader } from "@/components/site-header";
import { SpaceProvider } from "@/components/space-context";
import type { SwitcherTeam } from "@/components/space-switcher";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import type { RecentConversation, SectionNode, SectionProject } from "@/lib/data";

type AppShellProps = {
  children: React.ReactNode;
  tree: SectionNode[];
  ungroupedProjects: SectionProject[];
  sectionOptions: { id: string; label: string }[];
  // Active space: personal (teamId null) or a team the user belongs to.
  teamId?: string | null;
  role?: "owner" | "member" | null;
  teams: SwitcherTeam[];
  unreadCount: number;
  user: AccountMenuUser;
  // Personal space only — the assistant cannot see team boards.
  recentChats?: RecentConversation[];
};

export function AppShell({
  children,
  tree,
  ungroupedProjects,
  sectionOptions,
  teamId = null,
  role = null,
  teams,
  unreadCount,
  user,
  recentChats,
}: AppShellProps) {
  return (
    <SpaceProvider teamId={teamId} role={role}>
      <HeaderSlotsProvider>
        {/* Floating sidebar (see AppSidebar): 18rem keeps the card's inner
            width at 16rem after the 16px inset on each side; the collapsed
            rail is 56px wide, matching the health rail on tablets. */}
        <SidebarProvider
          defaultOpen
          className="relative isolate bg-background"
          style={{ "--sidebar-width": "18rem", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}
        >
          <GlowBackdrop tone="tasks" />
          <AppSidebar
            tree={tree}
            ungroupedProjects={ungroupedProjects}
            sectionOptions={sectionOptions}
            teams={teams}
            recentChats={recentChats}
          />
          {/* h-svh (not min-h-svh) is load-bearing: every page's own root
              (dashboard-shell, project-board-view, chat-panel, …) sizes itself
              with h-full and manages its own overflow-y-auto region assuming
              this container is clamped to the viewport. min-h-svh only sets a
              floor, so with no explicit height a flex column sizes to its
              content instead of the viewport — a tall message list (or any
              page with more than one screen of content) grew this container
              past the viewport and pushed the composer down with it, so the
              whole document scrolled instead of just each page's own region. */}
          {/* From md up the content is a floating card like the sidebar:
              16px from the top, right and bottom (the sidebar's own inset
              supplies the gap on the left), so the height is clamped to the
              viewport minus 2rem instead of h-svh. */}
          <SidebarInset className="h-svh min-w-0 overflow-hidden bg-transparent md:my-4 md:mr-4 md:h-[calc(100svh-2rem)] md:rounded-2xl md:border md:border-border/70 md:bg-background/80 md:shadow-lg md:shadow-black/5 md:backdrop-blur-xl dark:md:shadow-black/30">
            <SiteHeader basePath={teamId ? `/teams/${teamId}` : ""} unreadCount={unreadCount} user={user} />
            {children}
          </SidebarInset>
          {/* Phones: the floating dock replaces the sidebar's top-level links;
              the page runs edge to edge underneath it. */}
          <AppDock />
          {/* The chat assistant operates on personal data only. */}
          {teamId ? null : <ChatWidget />}
        </SidebarProvider>
      </HeaderSlotsProvider>
    </SpaceProvider>
  );
}
