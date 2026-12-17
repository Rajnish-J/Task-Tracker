import { z } from "zod";

import { mutationRoute } from "@/lib/api/mutate";
import { updateProjectSectionCore } from "@/lib/db/mutations";

export const dynamic = "force-dynamic";

const schema = z.object({ sectionId: z.string().min(1).nullable() });

// Body: { sectionId: string | null }; null ungroups the project.
export const PUT = mutationRoute(async ({ space, body, params }) => {
  const { sectionId } = schema.parse(body);
  await updateProjectSectionCore({ projectId: params.id, sectionId }, space);
  return {};
});
