export const RESOURCES = ["project", "section", "column", "task"] as const;
export const ACTIONS = ["create", "update", "delete"] as const;
export type PermissionPair = { resource: (typeof RESOURCES)[number]; action: (typeof ACTIONS)[number] };

export const ALL_PROJECTS = "*";
export const PAIRS: PermissionPair[] = RESOURCES.flatMap((resource) => ACTIONS.map((action) => ({ resource, action })));
export const pairKey = (p: PermissionPair) => `${p.resource}:${p.action}`;

// What a member may do across every project (the team-wide default).
export const teamWideGrants = (grid: Record<string, Record<string, string[]>>, userId: string) =>
  new Set(grid[userId]?.[ALL_PROJECTS] ?? []);

export const permissionLabel = (p: PermissionPair) => `${p.action[0].toUpperCase()}${p.action.slice(1)} ${p.resource}s`;
