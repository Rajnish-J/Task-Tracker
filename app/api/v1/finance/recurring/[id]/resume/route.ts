import { apiHandler } from "@/lib/api/handler";
import { resumeRuleCore } from "@/lib/finance/mutations";
import { ruleTargetSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ user, params, today }) => {
    await resumeRuleCore(user.id, ruleTargetSchema.parse({ id: params.id }), today);
    return null;
  },
});
