import { apiHandler } from "@/lib/api/handler";
import { withoutSealed } from "@/lib/api/health";
import { financeBody } from "@/lib/api/finance";
import { getAccountFirstActivityForUser, getFinanceAccountsForUser } from "@/lib/finance/data";
import { createAccountCore } from "@/lib/finance/mutations";
import { accountSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Every account, archived ones included, in the user's order, with each
// account's earliest activity date (for the opening-date rule).
export const GET = apiHandler({
  handler: async ({ user }) => {
    const [accounts, firstActivity] = await Promise.all([
      getFinanceAccountsForUser(user.id),
      getAccountFirstActivityForUser(user.id),
    ]);
    return accounts.map((account) => ({ ...withoutSealed(account), firstActivityOn: firstActivity[account.id] ?? null }));
  },
});

// Body: { name, type, icon?, color?, openingBalance? ("1,000.50"), openingDate? }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => createAccountCore(user.id, accountSchema.parse(body)),
});
