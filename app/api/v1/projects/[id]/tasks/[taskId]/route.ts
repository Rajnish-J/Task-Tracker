import { deleteRoute, mutationRoute } from "@/lib/api/mutate";
import { deleteTaskCore, updateTaskCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

export const PATCH = mutationRoute(async ({ space, body, params }) => {
  await updateTaskCore({ ...body, projectId: params.id, taskId: params.taskId } as never, space);
  return {};
});

export const DELETE = deleteRoute(async ({ space, params }) => {
  await deleteTaskCore({ projectId: params.id, taskId: params.taskId }, space);
  return {};
});
