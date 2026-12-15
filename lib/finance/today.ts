import { getHealthToday } from "@/lib/health/today";

// The user's "today" for finance pages, actions and routes: the timezone the
// shell stored in a cookie (the same one health uses), falling back to the
// server's zone before it exists.
export async function getFinanceToday(): Promise<string> {
  return getHealthToday();
}
