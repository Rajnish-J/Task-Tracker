import { apiHandler } from "@/lib/api/handler";

export const dynamic = "force-dynamic";

export const GET = apiHandler({
  handler: ({ user }) => ({ id: user.id, email: user.email, name: user.name, image: user.image }),
});
