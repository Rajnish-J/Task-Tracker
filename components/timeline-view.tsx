import { HeaderBreadcrumb } from "@/components/header-slots";
import { TaskDetailsSheet } from "@/components/task-details-sheet";
import { TimelineBoard } from "@/components/timeline-board";
import { getTimelineData } from "@/lib/data";
import { getSpaceContext } from "@/lib/space";

// Server view shared by the personal and team timeline pages.
export async function TimelineView({ taskId, teamId }: { taskId?: string; teamId?: string }) {
  const projects = await getTimelineData(await getSpaceContext(teamId));

  // Locate the selected task (and its parent project's columns) across every project.
  const selected = taskId
    ? projects
        .flatMap((project) =>
          project.columns.flatMap((column) =>
            column.tasks.map((task) => ({ task, project }))
          )
        )
        .find(({ task }) => task.id === taskId) ?? null
    : null;

  const selectedProject = selected?.project ?? null;

  return (
    // overflow-hidden defeats the flex "min-height: auto" trap — see the note
    // on project-board-view.tsx's root.
    <div className="flex h-full flex-1 flex-col overflow-hidden">
      <HeaderBreadcrumb>
        <span className="text-foreground">Timeline</span>
      </HeaderBreadcrumb>
      <header className="border-b border-border/60 bg-background/80 px-4 py-4 backdrop-blur md:px-6">
        <p className="max-w-3xl text-sm text-muted-foreground">
          Plan across every project. User stories and their subtasks laid out against time, from
          creation to due date.
        </p>
      </header>

      <div className="flex-1 overflow-hidden">
        <TimelineBoard projects={projects} />
      </div>

      {selectedProject ? (
        <TaskDetailsSheet
          projectId={selectedProject.id}
          task={selected!.task}
          columns={selectedProject.columns.map((column) => ({ id: column.id, name: column.name }))}
        />
      ) : (
        <TaskDetailsSheet projectId="" task={null} columns={[]} />
      )}
    </div>
  );
}
