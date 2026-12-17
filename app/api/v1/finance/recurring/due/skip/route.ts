import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { skipOccurrenceCore } from "@/lib/finance/mutations";
import { occurrenceSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { ruleId, month }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body, today }) => {
    await skipOccurrenceCore(user.id, occurrenceSchema.parse(body), today);
    return null;
  },
});
