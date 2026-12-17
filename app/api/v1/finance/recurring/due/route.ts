import { apiHandler } from "@/lib/api/handler";
import { loadDueRecurring } from "@/lib/finance/data";

export const dynamic = "force-dynamic";

// Confirm-mode items due as of today (missed months included).
export const GET = apiHandler({
  handler: ({ user, today }) => loadDueRecurring(user.id, today),
});
