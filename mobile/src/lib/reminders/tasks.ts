import { statusKeyFromColumnName } from "@/lib/task-status";
import { apiGet } from "~/lib/api/client";
import type { TeamsResponse } from "~/lib/space/space";
import type { TimelineProject, TimelineResponse } from "~/lib/tasks/types";

import { at, type Reminder } from "./plan";

// A reminder on the due date of every unfinished task in one space.
export function taskReminders(projects: TimelineProject[], teamId: string | null, time: string): Reminder[] {
  return projects.flatMap((project) =>
    project.columns
      .filter((column) => statusKeyFromColumnName(column.name) !== "done")
      .flatMap((column) =>
        column.tasks.flatMap((task) =>
          task.dueDate
            ? [{
                id: `tasks:${task.id}`,
                kind: "tasks" as const,
                at: at(task.dueDate.slice(0, 10), time),
                title: "Task due today",
                body: `${task.title} · ${project.name}`,
                data: { url: `/tasks/task?projectId=${encodeURIComponent(project.id)}&taskId=${encodeURIComponent(task.id)}`, teamId },
              }]
            : [],
        ),
      ),
  );
}

// Tasks have no assignee, so this covers the personal space and every team.
export async function loadTaskReminders(time: string): Promise<Reminder[]> {
  const { teams } = await apiGet<TeamsResponse>("/teams");
  const spaces = [null, ...teams.map((team) => team.id)];
  const lists = await Promise.all(
    spaces.map(async (teamId) => {
      const { projects } = await apiGet<TimelineResponse>("/timeline", { teamId: teamId ?? undefined });
      return taskReminders(projects, teamId, time);
    }),
  );
  return lists.flat();
}
