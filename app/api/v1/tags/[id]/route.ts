import { deleteRoute } from "@/lib/api/mutate";
import { deleteTagCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

// Detaches the tag from tagged items; nothing else is deleted.
export const DELETE = deleteRoute(async ({ space, params }) => {
  await deleteTagCore(params.id, space);
  return {};
});
