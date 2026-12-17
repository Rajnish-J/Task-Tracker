import { apiHandler } from "@/lib/api/handler";
import { db } from "@/lib/db";
import { getDueRecurringForUser } from "@/lib/finance/recurring-queries";

export const dynamic = "force-dynamic";

// Confirm-mode items due as of today (missed months included).
export const GET = apiHandler({
  handler: ({ user, today }) => getDueRecurringForUser(db, user.id, today),
});
