import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { withoutSealed } from "@/lib/api/health";
import { pickTargets } from "@/lib/health/calculations";
import type { HealthTargets } from "@/lib/health/calculations";
import type { Sex } from "@/lib/health/constants";
import { getHealthProfileForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { type HealthSettingsUpdate, updateHealthSettingsCore } from "@/lib/health/mutations";
import { updateHealthSettingsSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// Body: { section: "profile" | "goal" | "activity" | "targets" | "units", ...fields }.
// One section per request, exactly like the web's settings forms.
export const PATCH = apiHandler({
  body: z.record(z.string(), z.unknown()),
  handler: async ({ user, body, today }) => {
    const profile = await getHealthProfileForUser(user.id);
    if (!profile) throw new HealthValidationError("not_found", "Set up your health profile first.");
    const values = updateHealthSettingsSchema(today, profile.sex as Sex).parse(body);

    let update: HealthSettingsUpdate;
    switch (values.section) {
      case "profile":
        update = { section: "profile", values: { dateOfBirth: values.dateOfBirth, sex: values.sex, heightCm: values.heightCm as number } };
        break;
      case "goal":
        update = {
          section: "goal",
          values: { goal: values.goal, targetWeightKg: values.targetWeightKg as number | null, weeklyRateKg: values.weeklyRateKg as number },
        };
        break;
      case "activity":
        update = { section: "activity", values: { activityLevel: values.activityLevel } };
        break;
      case "targets":
        update = { section: "targets", values: pickTargets(values as unknown as HealthTargets) };
        break;
      case "units":
        update = { section: "units", values: { unitSystem: values.unitSystem } };
        break;
    }
    await updateHealthSettingsCore(user.id, update);
    return { profile: withoutSealed(await getHealthProfileForUser(user.id)) };
  },
});
