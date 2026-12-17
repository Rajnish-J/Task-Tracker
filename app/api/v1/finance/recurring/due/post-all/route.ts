import { apiHandler } from "@/lib/api/handler";
import { postAllDueForUser } from "@/lib/finance/data";

export const dynamic = "force-dynamic";

// Post every due item at its rule's usual amount, like the web's "Post all".
// One that fails is left due and counted in `failed`.
export const POST = apiHandler({
  handler: ({ user, today }) => postAllDueForUser(user.id, today),
});
