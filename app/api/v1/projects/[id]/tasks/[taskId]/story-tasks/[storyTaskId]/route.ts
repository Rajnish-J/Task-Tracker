import { deleteRoute, mutationRoute } from "@/lib/api/mutate";
import { deleteStoryTaskCore, toggleStoryTaskCore, updateStoryTaskCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// Body with `isDone` only toggles; a full body (title, priority, ...) edits.
export const PATCH = mutationRoute(async ({ space, body, params }) => {
  const ids = { projectId: params.id, taskId: params.taskId, storyTaskId: params.storyTaskId };
  if ("isDone" in body && !("title" in body)) {
    await toggleStoryTaskCore({ ...ids, isDone: body.isDone } as never, space);
  } else {
    await updateStoryTaskCore({ ...body, ...ids } as never, space);
  }
  return {};
});

export const DELETE = deleteRoute(async ({ space, params }) => {
  await deleteStoryTaskCore(
    { projectId: params.id, taskId: params.taskId, storyTaskId: params.storyTaskId },
    space,
  );
  return {};
});
