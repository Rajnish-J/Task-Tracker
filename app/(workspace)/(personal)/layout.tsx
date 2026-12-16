import { PreferencesBoot } from "@/components/preferences-boot";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/auth-session";
import { flattenSectionTree, getRecentConversations, getSectionsTree } from "@/lib/data";
import { getUnreadNotificationCount, getUserTeams } from "@/lib/team-data";

export const dynamic = "force-dynamic";

export default async function PersonalWorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [{ tree, ungroupedProjects }, teams, unreadCount, recentChats, user] = await Promise.all([
    getSectionsTree(),
    getUserTeams(),
    getUnreadNotificationCount(),
    getRecentConversations(),
    getCurrentUser(),
  ]);
  const sectionOptions = flattenSectionTree(tree);

  return (
    <PreferencesBoot>
      <AppShell
        tree={tree}
        ungroupedProjects={ungroupedProjects}
        sectionOptions={sectionOptions}
        teams={teams}
        unreadCount={unreadCount}
        recentChats={recentChats}
        user={{ name: user.name, email: user.email, image: user.image }}
      >
        {children}
      </AppShell>
    </PreferencesBoot>
  );
}
