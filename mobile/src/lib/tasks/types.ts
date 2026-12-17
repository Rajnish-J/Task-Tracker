// Response shapes of the Task Tracker /api/v1 routes (mirrors lib/data.ts getDashboardData).
export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type DashboardProject = {
  id: string; name: string; slug: string; columnCount: number; taskCount: number;
  todo: number; inProgress: number; done: number; totalStoryTasks: number; storyTasksDone: number; updatedAt: string;
};

export type Dashboard = {
  totalProjects: number; totalTasks: number; todo: number; inProgress: number; review: number; done: number;
  overdue: number; dueSoon: number; totalStoryTasks: number; storyTasksDone: number;
  statusBreakdown: { name: string; count: number; color: string }[];
  priorityBreakdown: { priority: Priority; count: number }[];
  storyTaskBreakdown: { name: string; count: number }[];
  projects: DashboardProject[];
};

export type DashboardResponse = { dashboard: Dashboard; tagged: unknown };

export type Tag = { id: string; name: string; color: string };
export type SectionProject = {
  id: string; name: string; slug: string; taskCount: number; description: string | null;
  dueDate: string | null; sectionId: string | null; tag: Tag | null;
};
export type SectionNode = {
  id: string; name: string; slug: string; parentId: string | null; position: number; description: string | null;
  tag: Tag | null; projects: SectionProject[]; children: SectionNode[]; taskCount: number;
};
export type SectionsTree = { tree: SectionNode[]; ungroupedProjects: SectionProject[] };

export type StoryTask = {
  id: string; title: string; description: string | null; referenceUrl: string | null; priority: Priority;
  dueDate: string | null; isDone: boolean; position: number; tag: Tag | null;
};
export type BoardTask = {
  id: string; title: string; shortDescription: string | null; description: string | null; notes: string | null;
  referenceUrl: string | null; priority: Priority; dueDate: string | null; position: number; columnId: string;
  tag: Tag | null; storyTasks: StoryTask[];
};
export type BoardColumn = { id: string; name: string; color: string | null; position: number; tasks: BoardTask[] };
export type ProjectBoard = { id: string; name: string; description: string | null; tag: Tag | null; columns: BoardColumn[] };

export type SectionBoardCard = {
  id: string; title: string; shortDescription: string | null; description: string | null; notes: string | null;
  priority: Priority; dueDate: string | null; projectId: string; projectName: string; position: number; createdAt: string;
  tag: Tag | null; storyTasks: { id: string; title: string; priority: Priority; dueDate: string | null; isDone: boolean; tag: Tag | null }[];
};
export type SectionBoardLane = { key: string; label: string; color: string; tasks: SectionBoardCard[] };
export type SectionBoard = { section: { id: string; name: string; slug: string; description: string | null }; lanes: SectionBoardLane[] };

export type TimelineTask = BoardTask & { createdAt: string; projectId: string };
export type TimelineProject = { id: string; name: string; columns: { id: string; name: string; tasks: TimelineTask[] }[] };
export type TimelineResponse = { projects: TimelineProject[] };

export type TeamSummary = {
  id: string; name: string; description: string | null; color: string | null; icon: string | null;
  createdAt: string; role: "owner" | "member"; memberCount: number;
};
export type TeamsOverview = { teams: unknown; overview: { teams: TeamSummary[]; canCreateTeam: boolean } };
export type TeamUser = { id: string; name: string; email: string; image: string | null };
export type TeamDetail = {
  id: string; name: string; description: string | null; color: string | null; icon: string | null; role: "owner" | "member"; currentUserId: string;
  // userId -> project scope ("*" = every project) -> "resource:action"
  memberPermissions: Record<string, Record<string, string[]>>;
  members: { id: string; role: "owner" | "member"; user: TeamUser }[];
  pendingInvitations: { id: string; invitee: TeamUser }[];
};
