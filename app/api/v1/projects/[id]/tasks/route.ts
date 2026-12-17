import { mutationRoute } from "@/lib/api/mutate";
import { createTaskCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

export const POST = mutationRoute(async ({ space, body, params }) => {
  await createTaskCore({ ...body, projectId: params.id } as never, space);
  return {};
});
