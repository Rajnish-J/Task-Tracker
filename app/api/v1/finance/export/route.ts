import { getApiUser, unauthorized } from "@/lib/api/auth";
import { errorResponse, todayForRequest } from "@/lib/api/handler";
import { financeExportResponse } from "@/lib/finance/export-download";

export const dynamic = "force-dynamic";
// exceljs needs Node APIs.
export const runtime = "nodejs";

// The user's finance data as a download, on the bearer token:
//   ?format=xlsx (default) | csv, ?from=YYYY-MM &to=YYYY-MM, ?account=<id> (repeat).
// A file, so no JSON envelope on success; errors use the envelope.
export async function GET(request: Request) {
  try {
    const user = await getApiUser(request);
    if (!user) return unauthorized();
    return await financeExportResponse(user.id, new URL(request.url).searchParams, todayForRequest(request));
  } catch (error) {
    return errorResponse(error);
  }
}
