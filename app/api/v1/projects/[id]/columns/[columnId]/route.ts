import { deleteRoute, mutationRoute } from "@/lib/api/mutate";
import { deleteColumnCore, updateColumnCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

export const PATCH = mutationRoute(async ({ space, body, params }) => {
  await updateColumnCore({ ...body, projectId: params.id, columnId: params.columnId } as never, space);
  return {};
});

export const DELETE = deleteRoute(async ({ space, params }) => {
  await deleteColumnCore({ projectId: params.id, columnId: params.columnId }, space);
  return {};
});
