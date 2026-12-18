import { apiHandler } from "@/lib/api/handler";
import { pauseRuleCore } from "@/lib/finance/mutations";
import { ruleTargetSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ user, params }) => {
    await pauseRuleCore(user.id, ruleTargetSchema.parse({ id: params.id }));
    return null;
  },
});
