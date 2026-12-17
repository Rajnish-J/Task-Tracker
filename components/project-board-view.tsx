import { format } from "date-fns";

import { BoardHeaderControls } from "@/components/board-header-controls";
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
  const space = await getSpaceContext(teamId);
  const [project, { tree }] = await Promise.all([
    getProjectBoard(projectId, space),
    getSectionsTree(space),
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
      <header className="border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur md:px-6 md:py-4">
        <div className="flex flex-col gap-3 md:gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2 md:gap-3">
              <h1 className="truncate text-xl font-semibold tracking-tight md:text-2xl">{project.name}</h1>
              <Badge variant="secondary">{project.columns.length} columns</Badge>
              <Badge variant="secondary">
                {project.columns.reduce((count, column) => count + column.tasks.length, 0)} tasks
              </Badge>
            </div>
            {/* Phones skip the description: the board is what they came for. */}
            <p className="hidden max-w-3xl text-sm text-muted-foreground md:block">
              {project.description?.trim() ||
                `Board updated ${format(project.updatedAt, "MMM d, yyyy")} with project-specific workflows and task details.`}
            </p>
          </div>
          <BoardHeaderControls
            secondary={
              <>
                {canManageStructure ? (
                  <ProjectSectionSelect
                    projectId={project.id}
                    currentSectionId={project.sectionId}
                    sections={sectionOptions}
                  />
                ) : null}
                <ManageColumnsDialog project={project} />
                <CreateColumnDialog projectId={project.id} />
              </>
            }
            primary={
              <CreateTaskDialog
                projectId={project.id}
                columns={project.columns.map((column) => ({ id: column.id, name: column.name }))}
              />
            }
          />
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
