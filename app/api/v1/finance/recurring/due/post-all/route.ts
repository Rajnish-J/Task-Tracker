import { apiHandler } from "@/lib/api/handler";
import { db } from "@/lib/db";
import { getDueRecurringForUser } from "@/lib/finance/recurring-queries";
import { postOccurrenceCore } from "@/lib/finance/mutations";

export const dynamic = "force-dynamic";

// Post every due item at its rule's usual amount, like the web's "Post all".
// One that fails is left due and counted in `failed`.
export const POST = apiHandler({
  handler: async ({ user, today }) => {
    const due = await getDueRecurringForUser(db, user.id, today);
    let posted = 0;
    let failed = 0;
    for (const item of due.items) {
      try {
        await postOccurrenceCore(user.id, { ruleId: item.ruleId, month: item.month }, today);
        posted += 1;
      } catch {
        failed += 1;
      }
    }
    return { posted, failed };
  },
});
