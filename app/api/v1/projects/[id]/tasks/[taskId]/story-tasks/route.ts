import { mutationRoute } from "@/lib/api/mutate";
import { createStoryTaskCore, updateStoryTasksBatchCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

export const POST = mutationRoute(async ({ space, body, params }) => {
  await createStoryTaskCore({ ...body, projectId: params.id, taskId: params.taskId } as never, space);
  return {};
});

// Batch update. Body: { items: [{ storyTaskId, title, priority, ... }] }
export const PUT = mutationRoute(async ({ space, body, params }) => {
  await updateStoryTasksBatchCore({ ...body, projectId: params.id, taskId: params.taskId } as never, space);
  return {};
});
