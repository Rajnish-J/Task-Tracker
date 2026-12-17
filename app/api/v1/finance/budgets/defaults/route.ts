import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { promoteOverridesToDefaultsCore } from "@/lib/finance/mutations";
import { promoteBudgetsSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Make the month's overrides the defaults. Body: { month }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => promoteOverridesToDefaultsCore(user.id, promoteBudgetsSchema.parse(body).month),
});
