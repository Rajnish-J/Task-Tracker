import { apiHandler } from "@/lib/api/handler";
import { getTransactionFormDataForUser } from "@/lib/finance/data";

export const dynamic = "force-dynamic";

// What the add / edit form offers: accounts, categories (archived flagged),
// recent categories and descriptions, the default account and this month's
// budgets.
export const GET = apiHandler({
  handler: ({ user, today }) => getTransactionFormDataForUser(user.id, today),
});
