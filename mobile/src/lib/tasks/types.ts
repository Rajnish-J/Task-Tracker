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
