import { NextResponse } from "next/server";

import { apiFailure, getApiUser, unauthorized } from "@/lib/api/auth";
import { errorResponse, todayForRequest } from "@/lib/api/handler";
import { buildHealthExport, exportResponse } from "@/lib/health/export";

export const dynamic = "force-dynamic";

// The user's health data as a download, on the bearer token: ?format=json (all
// tables, default) or ?format=csv (weigh-ins). A file, so no JSON envelope on
// success; errors use the envelope.
export async function GET(request: Request) {
  try {
    const user = await getApiUser(request);
    if (!user) return unauthorized();
    const format = new URL(request.url).searchParams.get("format");
    if (format !== null && format !== "json" && format !== "csv") {
      return NextResponse.json(apiFailure("invalid", "format must be json or csv.", { format: "Use json or csv." }), { status: 400 });
    }
    return exportResponse(await buildHealthExport(user.id, format === "csv" ? "csv" : "json", todayForRequest(request)));
  } catch (error) {
    return errorResponse(error);
  }
}
