import { financeExportResponse } from "@/lib/finance/export-download";
import { FinanceValidationError } from "@/lib/finance/errors";
import { getFinanceApiUserId } from "@/lib/finance/session";
import { getFinanceToday } from "@/lib/finance/today";

export const dynamic = "force-dynamic";
// exceljs needs Node APIs.
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

function fail(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: NO_STORE });
}

// Downloads the signed-in user's finance data (spec 11 FT-SET-05 / FT-SET-06).
//   ?format=xlsx   (default) Summary, one sheet per month, All transactions
//   ?format=csv    one flat table (spec 11 FT-SET-06)
//   ?from=YYYY-MM &to=YYYY-MM   default: the start of history → this month
//   ?account=<id>  repeat to limit to some accounts
// Only the caller's own rows are read.
export async function GET(request: Request) {
  // 401 rather than a redirect: this is a download, not a page.
  const userId = await getFinanceApiUserId();
  if (!userId) return fail("Sign in to export your data.", 401);
  try {
    return await financeExportResponse(userId, new URL(request.url).searchParams, await getFinanceToday());
  } catch (error) {
    if (error instanceof FinanceValidationError) return fail(error.message, 400);
    throw error;
  }
}
