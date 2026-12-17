import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { postOccurrenceCore } from "@/lib/finance/mutations";
import { postOccurrenceSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { ruleId, month, amountMinor? } (the amount overrides the rule's).
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body, today }) => postOccurrenceCore(user.id, postOccurrenceSchema.parse(body), today),
});
