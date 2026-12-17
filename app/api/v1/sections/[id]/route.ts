import { deleteRoute, mutationRoute } from "@/lib/api/mutate";
import { deleteSectionCore, updateSectionCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

export const PATCH = mutationRoute(async ({ space, body, params }) => {
  await updateSectionCore({ ...body, sectionId: params.id } as never, space);
  return {};
});

// Child sections move to the top level and member projects are ungrouped.
export const DELETE = deleteRoute(async ({ space, params }) => {
  await deleteSectionCore(params.id, space);
  return {};
});
