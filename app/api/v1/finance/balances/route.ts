import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { loadAccountBalances } from "@/lib/finance/data";
import { isoDateSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Each account's balance, in minor units, at the end of `?asOf=YYYY-MM-DD`
// (default: today).
export const GET = apiHandler({
  query: z.object({ asOf: isoDateSchema.optional() }),
  handler: async ({ user, query, today }) => ({
    asOf: query.asOf ?? today,
    balances: await loadAccountBalances(user.id, query.asOf ?? today),
  }),
});
