import { apiHandler } from "@/lib/api/handler";
import { archiveAccountCore, unarchiveAccountCore } from "@/lib/finance/mutations";
import { accountIdSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Archived accounts leave pickers and the Overview but keep counting in history.
export const POST = apiHandler({
  handler: async ({ user, params }) => {
    await archiveAccountCore(user.id, accountIdSchema.parse({ id: params.id }).id);
    return null;
  },
});

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await unarchiveAccountCore(user.id, accountIdSchema.parse({ id: params.id }).id);
    return null;
  },
});
