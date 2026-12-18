import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { deleteRuleCore, updateRuleCore } from "@/lib/finance/mutations";
import { ruleTargetSchema, toRuleInput, updateRecurringRuleSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ user, body, params, today }) =>
    updateRuleCore(user.id, toRuleInput(updateRecurringRuleSchema(today).parse({ ...body, id: params.id }))),
});

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await deleteRuleCore(user.id, ruleTargetSchema.parse({ id: params.id }));
    return null;
  },
});
