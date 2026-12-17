import { buildHealthExport, exportResponse } from "@/lib/health/export";
import { getHealthApiUserId } from "@/lib/health/session";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

// Downloads the signed-in user's health data (spec 3 HT-METRIC-05).
//   ?format=json  every health table, owner-scoped (default)
//   ?format=csv   weigh-in history
// Only the caller's own rows are read; global catalog foods are not included.
export async function GET(request: Request) {
  // 401 rather than a redirect: this is a download, not a page.
  const userId = await getHealthApiUserId();
  if (!userId) {
    return Response.json({ error: "Sign in to export your data." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";
  return exportResponse(await buildHealthExport(userId, format, await getHealthToday()));
}
