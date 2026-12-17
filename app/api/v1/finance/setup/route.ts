import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { getFinanceAccountsForUser, getFinanceSettingsForUser } from "@/lib/finance/data";
import { completeFinanceSetupCore } from "@/lib/finance/mutations";
import { completeSetupSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Whether first-run setup is done, with the default account when it is.
export const GET = apiHandler({
  handler: async ({ user }) => {
    const settings = await getFinanceSettingsForUser(user.id);
    const accounts = settings?.setupCompletedAt ? await getFinanceAccountsForUser(user.id) : [];
    return {
      setupComplete: Boolean(settings?.setupCompletedAt),
      defaultAccountId: settings?.defaultAccountId ?? null,
      accountCount: accounts.length,
    };
  },
});

// The setup wizard: { mode: "fresh" | "import", accounts?, defaultIndex?,
// categoryKeys? }. Idempotent like the web: a second call answers
// `alreadyDone: true` and changes nothing.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => completeFinanceSetupCore(user.id, completeSetupSchema.parse(body)),
});
