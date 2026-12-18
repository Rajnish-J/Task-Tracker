import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { deleteAllFinanceDataCore } from "@/lib/finance/mutations";
import { deleteAllDataSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// "Delete all finance data". Body: { confirmation: "DELETE" }.
export const DELETE = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    deleteAllDataSchema.parse(body);
    return deleteAllFinanceDataCore(user.id);
  },
});
