// A space is the user's personal workspace (teamId null) or a team they belong to.
// Every Task Tracker request carries `teamId` as a query value, absent for personal.
export type Team = { id: string; name: string; color: string | null; icon: string | null; role: "owner" | "member" };
export type TeamsResponse = { teams: Team[] };

export const PERSONAL = "Personal";

// Query keys for anything that depends on the space start with this, so a switch
// reloads (and never mixes) the personal and team data.
export const spaceKey = (teamId: string | null, ...parts: unknown[]) => ["space", teamId ?? "personal", ...parts] as const;

export const spaceQuery = (teamId: string | null) => (teamId ? { teamId } : undefined);

// A saved space that is no longer one of the user's teams falls back to personal.
export const resolveTeamId = (saved: string | null, teams: Team[]) => (saved && teams.some((t) => t.id === saved) ? saved : null);

export const spaceName = (teamId: string | null, teams: Team[]) => teams.find((t) => t.id === teamId)?.name ?? PERSONAL;
