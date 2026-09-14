import { format } from "date-fns";

import { CreateColumnDialog } from "@/components/create-column-dialog";
import { CreateTaskDialog } from "@/components/create-task-dialog";
import { HeaderBreadcrumb } from "@/components/header-slots";
import { KanbanBoard } from "@/components/kanban-board";
import { ManageColumnsDialog } from "@/components/manage-columns-dialog";
import { ProjectSectionSelect } from "@/components/project-section-select";
import { TaskDetailsSheet } from "@/components/task-details-sheet";
import { Badge } from "@/components/ui/badge";
import { flattenSectionTree, getProjectBoard, getSectionsTree } from "@/lib/data";
import { getSpaceContext } from "@/lib/space";

// Server view shared by the personal and team project pages. In a team,
// moving the project between sections is structure work and stays owner-only;
// columns/cards are open to every member.
export async function ProjectBoardView({
  projectId,
  taskId,
  teamId,
}: {
  projectId: string;
  taskId?: string;
  teamId?: string;
}) {
  const [space, project, { tree }] = await Promise.all([
    getSpaceContext(teamId),
    getProjectBoard(projectId, teamId),
    getSectionsTree(teamId),
  ]);
  const sectionOptions = flattenSectionTree(tree);
  const canManageStructure = !space.teamId || space.role === "owner";

  const selectedTask = taskId
    ? project.columns.flatMap((column) => column.tasks).find((task) => task.id === taskId) ?? null
    : null;

  return (
    // overflow-hidden defeats the flex "min-height: auto" trap (a flex item's
    // default minimum size is its content's natural height, not 0) — without
    // it this div refuses to shrink to the space SidebarInset actually has,
    // and the board below would get silently clipped instead of scrolling in
    // its own region (see the note on chat-page.tsx's root for the full story).
    <div className="flex h-full flex-1 flex-col overflow-hidden">
      <HeaderBreadcrumb>
        <span>Projects</span>
        <span>/</span>
        <span className="text-foreground">{project.name}</span>
      </HeaderBreadcrumb>
      <header className="border-b border-border/60 bg-background/80 px-4 py-4 backdrop-blur md:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
              <Badge variant="secondary">{project.columns.length} columns</Badge>
              <Badge variant="secondary">
                {project.columns.reduce((count, column) => count + column.tasks.length, 0)} tasks
              </Badge>
            </div>
            <p className="max-w-3xl text-sm text-muted-foreground">
              {project.description?.trim() ||
                `Board updated ${format(project.updatedAt, "MMM d, yyyy")} with project-specific workflows and task details.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManageStructure ? (
              <ProjectSectionSelect
                projectId={project.id}
                currentSectionId={project.sectionId}
                sections={sectionOptions}
              />
            ) : null}
            <ManageColumnsDialog project={project} />
            <CreateColumnDialog projectId={project.id} />
            <CreateTaskDialog
              projectId={project.id}
              columns={project.columns.map((column) => ({ id: column.id, name: column.name }))}
            />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-hidden">
        <KanbanBoard project={project} />
      </div>

      <TaskDetailsSheet
        projectId={project.id}
        task={selectedTask}
        columns={project.columns.map((column) => ({ id: column.id, name: column.name }))}
      />
    </div>
  );
}
