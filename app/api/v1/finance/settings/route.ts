import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { getFinanceSettingsForUser } from "@/lib/finance/data";
import { updateFinanceSettingsCore } from "@/lib/finance/mutations";
import { updateSettingsSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  handler: async ({ user }) => {
    const settings = await getFinanceSettingsForUser(user.id);
    return {
      setupComplete: Boolean(settings?.setupCompletedAt),
      defaultAccountId: settings?.defaultAccountId ?? null,
      weekStartsOn: settings?.weekStartsOn ?? 1,
    };
  },
});

// Body: { defaultAccountId }.
export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    await updateFinanceSettingsCore(user.id, updateSettingsSchema.parse(body));
    return null;
  },
});
