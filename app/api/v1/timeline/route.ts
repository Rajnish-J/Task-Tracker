import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { apiSpace, spaceQuery } from "@/lib/api/space";
import { getTimelineData } from "@/lib/data";

export const dynamic = "force-dynamic";

const timelineQuery = spaceQuery.extend({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

// The web timeline's data. A task spans its creation day to its due date (or
// just its creation day with no due date); with `from` and/or `to`, only tasks
// whose span overlaps that range are returned. Without them, all of it.
export const GET = apiHandler({
  query: timelineQuery,
  handler: async ({ user, query }) => {
    const projects = await getTimelineData(await apiSpace(user, query.teamId));
    const { from, to } = query;
    if (!from && !to) return { projects };

    const overlaps = (createdAt: Date, dueDate: Date | null) => {
      const start = createdAt;
      const end = dueDate && dueDate > createdAt ? dueDate : createdAt;
      return (!to || start <= to) && (!from || end >= from);
    };

    return {
      projects: projects.map((project) => ({
        ...project,
        columns: project.columns.map((column) => ({
          ...column,
          tasks: column.tasks.filter((task) => overlaps(task.createdAt, task.dueDate)),
        })),
      })),
    };
  },
});
