import { and, asc, count, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { notFound } from "next/navigation";

import { getTags } from "@/lib/data";
import { db } from "@/lib/db";
import { getTeamPermissionGrid } from "@/lib/db/permissions";
import { isExemptFromTeamLimit } from "@/lib/db/team-mutations";
import { TEAM_CREATION_LIMIT } from "@/lib/constants";
import { notifications, projects, sections, teamInvitations, teamMembers, teams, user } from "@/lib/db/schema";

// ---------------------------------------------------------------------------
// Team reads. Same posture as lib/data.ts: every function resolves the
// signed-in user itself and scopes queries to their memberships; a foreign
// team id 404s.
// ---------------------------------------------------------------------------

export type UserTeam = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  role: "owner" | "member";
};

// Teams the user belongs to, for the sidebar space switcher.
export async function getUserTeams(uid: string): Promise<UserTeam[]> {
  const rows = await db.query.teamMembers.findMany({
    where: eq(teamMembers.userId, uid),
    columns: { role: true },
    with: { team: { columns: { id: true, name: true, color: true, icon: true } } },
  });
  return rows
    .filter((row) => row.team)
    .map((row) => ({
      id: row.team.id,
      name: row.team.name,
      color: row.team.color,
      icon: row.team.icon,
      role: row.role as "owner" | "member",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Teams overview for /teams, plus whether the user may create another team.
export async function getTeamsOverview(user: { id: string; email: string }) {
  const [memberships, [{ value: createdCount }]] = await Promise.all([
    db.query.teamMembers.findMany({
      where: eq(teamMembers.userId, user.id),
      columns: { role: true },
      with: {
        team: {
          columns: {
            id: true,
            name: true,
            description: true,
            color: true,
            icon: true,
            createdAt: true,
          },
          with: { members: { columns: { id: true } } },
        },
      },
    }),
    db.select({ value: count() }).from(teams).where(eq(teams.creatorId, user.id)),
  ]);

  const list = memberships
    .filter((row) => row.team)
    .map((row) => ({
      id: row.team.id,
      name: row.team.name,
      description: row.team.description,
      color: row.team.color,
      icon: row.team.icon,
      createdAt: row.team.createdAt,
      role: row.role as "owner" | "member",
      memberCount: row.team.members.length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    teams: list,
    canCreateTeam: isExemptFromTeamLimit(user.email) || createdCount < TEAM_CREATION_LIMIT,
  };
}

async function loadMemberPermissions(teamId: string): Promise<Record<string, Record<string, string[]>>> {
  const grid = await getTeamPermissionGrid(teamId);
  return Object.fromEntries(
    [...grid.entries()].map(([userId, byProject]) => [
      userId,
      Object.fromEntries([...byProject.entries()].map(([scope, set]) => [scope, [...set]])),
    ]),
  );
}

function loadTeamProjects(teamId: string) {
  return db.query.projects.findMany({
    where: eq(projects.teamId, teamId),
    columns: { id: true, name: true, sectionId: true },
    orderBy: [asc(projects.position)],
  });
}

function loadTeamSections(teamId: string) {
  return db.query.sections.findMany({
    where: eq(sections.teamId, teamId),
    columns: { id: true, name: true, parentId: true },
    orderBy: [asc(sections.position)],
  });
}

// Full team detail for the team settings page. Membership-guarded; pending
// invitations are included only for the owner (members see the roster only).
export async function getTeam(teamId: string, uid: string) {
  const membership = await db.query.teamMembers.findFirst({
    where: and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, uid)),
    columns: { role: true },
  });
  if (!membership) notFound();
  const role = membership.role as "owner" | "member";

  const team = await db.query.teams.findFirst({
    where: eq(teams.id, teamId),
    columns: {
      id: true,
      name: true,
      description: true,
      color: true,
      icon: true,
      createdAt: true,
    },
    with: {
      members: {
        columns: { id: true, role: true, createdAt: true },
        with: { user: { columns: { id: true, name: true, email: true, image: true } } },
      },
      invitations: {
        columns: { id: true, status: true, createdAt: true },
        with: { invitee: { columns: { id: true, name: true, email: true, image: true } } },
      },
    },
  });
  if (!team) notFound();

  // Only the owner edits permissions, so the grid (and the project/section
  // tree it's scoped against) is only fetched for them — same role-gating
  // pattern as pendingInvitations below. Serialized as plain objects/arrays
  // (Map/Set don't cross the RSC boundary into the client component). Keyed
  // userId -> project scope ("*" or a projectId) -> PermissionKey[].
  const emptyProjects: Awaited<ReturnType<typeof loadTeamProjects>> = [];
  const emptySections: Awaited<ReturnType<typeof loadTeamSections>> = [];
  const [memberPermissions, teamProjects, teamSections, tags] = await Promise.all([
    role === "owner" ? loadMemberPermissions(teamId) : Promise.resolve({} as Record<string, Record<string, string[]>>),
    role === "owner" ? loadTeamProjects(teamId) : Promise.resolve(emptyProjects),
    role === "owner" ? loadTeamSections(teamId) : Promise.resolve(emptySections),
    getTags({ uid, teamId, role }),
  ]);

  return {
    id: team.id,
    name: team.name,
    description: team.description,
    color: team.color,
    icon: team.icon,
    createdAt: team.createdAt,
    role,
    currentUserId: uid,
    memberPermissions,
    projects: teamProjects,
    sections: teamSections,
    tags,
    members: team.members
      .map((member) => ({
        id: member.id,
        role: member.role as "owner" | "member",
        joinedAt: member.createdAt,
        user: member.user,
      }))
      .sort((a, b) => (a.role === b.role ? a.user.name.localeCompare(b.user.name) : a.role === "owner" ? -1 : 1)),
    pendingInvitations:
      role === "owner"
        ? team.invitations
            .filter((invitation) => invitation.status === "pending")
            .map((invitation) => ({
              id: invitation.id,
              createdAt: invitation.createdAt,
              invitee: invitation.invitee,
            }))
        : [],
  };
}

export type TeamDetail = Awaited<ReturnType<typeof getTeam>>;

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function getNotifications(uid: string, limit = 30) {
  return db.query.notifications.findMany({
    where: eq(notifications.userId, uid),
    orderBy: [desc(notifications.createdAt)],
    limit,
  });
}

export type NotificationRow = Awaited<ReturnType<typeof getNotifications>>[number];

export async function getUnreadNotificationCount(uid: string): Promise<number> {
  const [{ value }] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, uid), isNull(notifications.readAt)));
  return value;
}

// Pending invitations addressed to the current user, with live status of the
// underlying invitation so Accept/Decline buttons only render while actionable.
export async function getPendingInvitationStatuses(invitationIds: string[], uid: string) {
  if (invitationIds.length === 0) return new Map<string, string>();
  const rows = await db.query.teamInvitations.findMany({
    where: (teamInvitations, { and, eq, inArray }) =>
      and(inArray(teamInvitations.id, invitationIds), eq(teamInvitations.inviteeId, uid)),
    columns: { id: true, status: true },
  });
  return new Map(rows.map((row) => [row.id, row.status]));
}

// ---------------------------------------------------------------------------
// User search for the invite flow. Prefix-matches on name or email. Excludes
// the caller and, when a team is given, its members and pending invitees.
// Intentionally exposes registered emails to signed-in users (accepted
// product decision).
// ---------------------------------------------------------------------------

export type UserSearchResult = {
  id: string;
  name: string;
  email: string;
  image: string | null;
};

export async function searchUsers(
  uid: string,
  query: string,
  excludeTeamId?: string,
): Promise<UserSearchResult[]> {
  const term = query.trim().toLowerCase();
  if (!term) return [];

  // Escape LIKE wildcards so "100%" searches literally.
  const escaped = term.replace(/[\\%_]/g, (ch) => `\\${ch}`);

  const excludedIds = new Set<string>([uid]);
  if (excludeTeamId) {
    const [members, pending] = await Promise.all([
      db.query.teamMembers.findMany({
        where: eq(teamMembers.teamId, excludeTeamId),
        columns: { userId: true },
      }),
      db.query.teamInvitations.findMany({
        where: and(
          eq(teamInvitations.teamId, excludeTeamId),
          eq(teamInvitations.status, "pending"),
        ),
        columns: { inviteeId: true },
      }),
    ]);
    for (const member of members) excludedIds.add(member.userId);
    for (const invite of pending) excludedIds.add(invite.inviteeId);
  }

  const rows = await db.query.user.findMany({
    where: or(ilike(user.name, `%${escaped}%`), ilike(user.email, `%${escaped}%`)),
    columns: { id: true, name: true, email: true, image: true },
    orderBy: (user, { asc }) => [asc(user.email)],
    limit: 8 + excludedIds.size,
  });

  return rows.filter((row) => !excludedIds.has(row.id)).slice(0, 8);
}
