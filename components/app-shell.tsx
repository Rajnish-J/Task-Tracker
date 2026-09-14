import { AppSidebar } from "@/components/app-sidebar";
import { ChatWidget } from "@/components/chat/chat-widget";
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
  recentChats,
}: AppShellProps) {
  return (
    <SpaceProvider teamId={teamId} role={role}>
      <HeaderSlotsProvider>
        <SidebarProvider defaultOpen>
          <AppSidebar
            tree={tree}
            ungroupedProjects={ungroupedProjects}
            sectionOptions={sectionOptions}
            teams={teams}
            unreadCount={unreadCount}
            recentChats={recentChats}
          />
          <SidebarInset className="min-h-svh min-w-0 overflow-hidden">
            <SiteHeader basePath={teamId ? `/teams/${teamId}` : ""} unreadCount={unreadCount} />
            {children}
          </SidebarInset>
          {/* The chat assistant operates on personal data only. */}
          {teamId ? null : <ChatWidget />}
        </SidebarProvider>
      </HeaderSlotsProvider>
    </SpaceProvider>
  );
}
