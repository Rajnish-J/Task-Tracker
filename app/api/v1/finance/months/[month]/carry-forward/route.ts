import { notFound } from "next/navigation";

import { apiHandler } from "@/lib/api/handler";
import { getCarryForwardExplanationForUser } from "@/lib/finance/data";
import { isMonthKey } from "@/lib/finance/month";

export const dynamic = "force-dynamic";

// What makes up the month's carried-forward figure. `null` for a month
// outside history.
export const GET = apiHandler({
  handler: async ({ user, today, params }) => {
    if (!isMonthKey(params.month)) notFound();
    return getCarryForwardExplanationForUser(user.id, params.month, today);
  },
});
