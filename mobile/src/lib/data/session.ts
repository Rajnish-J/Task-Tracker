import { clearToken } from "~/lib/api/token";

import { wipeCache } from "./query-client";

// Sign out: forget the token and every cached read.
export async function endSession() {
  await clearToken();
  await wipeCache();
}
