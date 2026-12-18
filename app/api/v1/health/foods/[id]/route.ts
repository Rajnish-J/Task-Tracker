import { apiHandler } from "@/lib/api/handler";
import { healthBody, parseFoodBody } from "@/lib/api/health";
import { getFoodDetailForUser } from "@/lib/health/data";
import { HealthValidationError } from "@/lib/health/errors";
import { deleteCustomFoodCore, updateFoodCore } from "@/lib/health/mutations";
import { cuidSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

function foodId(raw: string | undefined): string {
  const parsed = cuidSchema("That food no longer exists.").safeParse(raw);
  if (!parsed.success) throw new HealthValidationError("not_found", "That food no longer exists.");
  return parsed.data;
}

// Everything the edit form prefills: all nutrients, aliases and servings.
export const GET = apiHandler({
  handler: async ({ user, params }) => {
    const food = await getFoodDetailForUser(user.id, foodId(params.id));
    if (!food) throw new HealthValidationError("not_found", "That food no longer exists.");
    return food;
  },
});

// Corrects a food. A catalog food is shared, so every user sees the change;
// past meals keep the values they were logged with.
export const PUT = apiHandler({
  body: healthBody,
  handler: async ({ user, body, params }) => updateFoodCore(user.id, foodId(params.id), parseFoodBody(body)),
});

// Deletes one of the user's own foods. Logged entries keep their snapshot.
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await deleteCustomFoodCore(user.id, foodId(params.id));
    return {};
  },
});
