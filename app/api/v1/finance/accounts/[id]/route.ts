import { notFound } from "next/navigation";

import { apiHandler } from "@/lib/api/handler";
import { withoutSealed } from "@/lib/api/health";
import { financeBody } from "@/lib/api/finance";
import { getFinanceAccountForUser } from "@/lib/finance/data";
import { deleteAccountCore, updateAccountCore } from "@/lib/finance/mutations";
import { accountIdSchema, updateAccountSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  handler: async ({ user, params }) => {
    const account = await getFinanceAccountForUser(user.id, accountIdSchema.parse({ id: params.id }).id);
    if (!account) notFound();
    return withoutSealed(account);
  },
});

// The same body as a create. Changing the opening balance or date follows the
// web's rules (an opening date can't pass the account's first transaction).
export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ user, body, params }) => updateAccountCore(user.id, updateAccountSchema.parse({ ...body, id: params.id })),
});

// Only an account nothing refers to can be deleted (409 "in_use" otherwise).
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await deleteAccountCore(user.id, accountIdSchema.parse({ id: params.id }).id);
    return null;
  },
});
