import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { withoutSealed } from "@/lib/api/health";
import { getHealthProfileForUser } from "@/lib/health/data";
import { saveOnboardingCore } from "@/lib/health/mutations";
import { saveOnboardingSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Creates the profile and today's weigh-in. Safe to repeat (idempotent), and
// validated by the same schema the web form uses, so the targets agree.
export const POST = apiHandler({
  body: z.record(z.string(), z.unknown()),
  handler: async ({ user, body, today }) => {
    const values = saveOnboardingSchema(today).parse(body);
    await saveOnboardingCore(user.id, values, today);
    return { profile: withoutSealed(await getHealthProfileForUser(user.id)) };
  },
});
