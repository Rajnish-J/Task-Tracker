import { mutationRoute } from "@/lib/api/mutate";
import { moveTaskCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// Body: { toColumnId, toIndex }
export const POST = mutationRoute(async ({ space, body, params }) => {
  await moveTaskCore({ ...body, projectId: params.id, taskId: params.taskId } as never, space);
  return {};
});
