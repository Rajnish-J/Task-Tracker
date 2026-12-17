import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { db } from "@/lib/db";
import { getRecurringPageForUser } from "@/lib/finance/recurring-queries";
import { createRuleCore } from "@/lib/finance/mutations";
import { recurringRuleSchema, toRuleInput } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// The Recurring page: rules with status and next due date, what is due, what is
// coming in 30 days and the monthly commitment.
export const GET = apiHandler({
  handler: ({ user, today }) => getRecurringPageForUser(db, user.id, today),
});

// Body: { kind, amount, accountId, toAccountId?, categoryId, subcategoryId?,
// description?, dayOfMonth, startMonth, endMonth?, mode: "auto" | "confirm" }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body, today }) =>
    createRuleCore(user.id, toRuleInput(recurringRuleSchema(today).parse(body))),
});
