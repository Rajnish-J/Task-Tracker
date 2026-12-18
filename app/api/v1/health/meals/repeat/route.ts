import { apiHandler } from "@/lib/api/handler";
import { healthBody, healthClock } from "@/lib/api/health";
import { repeatMealsCore } from "@/lib/health/mutations";
import { repeatMealsSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// "Repeat yesterday": body { fromDate, toDate, confirm? }. Answers
// status "needs_confirm", writing nothing, when toDate already has meals and
// `confirm` isn't true.
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ request, user, body }) => repeatMealsCore(user.id, repeatMealsSchema(healthClock(request).latest).parse(body)),
});
