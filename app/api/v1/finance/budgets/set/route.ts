import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { setBudgetCore } from "@/lib/finance/mutations";
import { setBudgetSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { categoryId, amount ("8,000"), scope: "default" | "month", month? }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    await setBudgetCore(user.id, setBudgetSchema.parse(body));
    return null;
  },
});
