import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { copyBudgetsFromPreviousMonthCore, previewCopyBudgetsCore } from "@/lib/finance/mutations";
import { copyBudgetsSchema, promoteBudgetsSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Copy last month's budgets. `POST` with `{ month, overwrite? }` does it;
// `PUT` with `{ month }` only previews what it would create or overwrite.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => copyBudgetsFromPreviousMonthCore(user.id, copyBudgetsSchema.parse(body)),
});

export const PUT = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => previewCopyBudgetsCore(user.id, promoteBudgetsSchema.parse(body).month),
});
