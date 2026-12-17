import { PreferencesBoot } from "@/components/preferences-boot";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/auth-session";
import { personalSpace } from "@/lib/db/mutations";
import { flattenSectionTree, getRecentConversations, getSectionsTree } from "@/lib/data";
import { getUnreadNotificationCount, getUserTeams } from "@/lib/team-data";

export const dynamic = "force-dynamic";

export default async function PersonalWorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  const [{ tree, ungroupedProjects }, teams, unreadCount, recentChats] = await Promise.all([
    getSectionsTree(personalSpace(user.id)),
    getUserTeams(user.id),
    getUnreadNotificationCount(user.id),
    getRecentConversations(user.id),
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
