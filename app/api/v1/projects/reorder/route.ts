import { mutationRoute } from "@/lib/api/mutate";
import { reorderProjectsCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// Body: { orderedIds: string[] }
export const POST = mutationRoute(async ({ space, body }) => {
  await reorderProjectsCore(body as never, space);
  return {};
});
