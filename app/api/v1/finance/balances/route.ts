import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { getAccountBalancesForUser } from "@/lib/finance/ledger-queries";
import { db } from "@/lib/db";
import { isoDateSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Each account's balance, in minor units, at the end of `?asOf=YYYY-MM-DD`
// (default: today).
export const GET = apiHandler({
  query: z.object({ asOf: isoDateSchema.optional() }),
  handler: async ({ user, query, today }) => ({
    asOf: query.asOf ?? today,
    balances: await getAccountBalancesForUser(db, user.id, query.asOf ?? today),
  }),
});
