import { apiHandler } from "@/lib/api/handler";
import { runAutoRecurringForUser } from "@/lib/finance/data";

export const dynamic = "force-dynamic";

// What the finance layout does on every visit: post what the user's auto-mode
// recurring rules have come due since the last one. Idempotent and never
// fatal (a failure is logged and answers 0).
export const POST = apiHandler({
  handler: async ({ user, today }) => ({ generated: await runAutoRecurringForUser(user.id, today) }),
});
