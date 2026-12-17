import { apiHandler } from "@/lib/api/handler";
import { getMeta } from "@/lib/api/meta";

export const dynamic = "force-dynamic";

export const GET = apiHandler({ public: true, handler: () => getMeta() });
