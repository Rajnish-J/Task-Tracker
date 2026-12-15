import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts } from "@/lib/db/finance-schema";
import { buildFinanceCsv, buildFinanceWorkbook } from "@/lib/finance/export";
import { exportFileName, parseExportRequest } from "@/lib/finance/export-format";
import { clampLedgerRange } from "@/lib/finance/ledger";
import { getLedgerAccounts, historyStartOf } from "@/lib/finance/ledger-queries";
import { currentMonth } from "@/lib/finance/month";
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

  const today = await getFinanceToday();
  const start = historyStartOf(await getLedgerAccounts(db, userId));
  const parsed = parseExportRequest(new URL(request.url).searchParams, { today, start });
  if (!parsed.ok) return fail(parsed.error, 400);
  const { format, accountIds } = parsed.value;
  // Months before the first one with any history, or after this one, hold nothing.
  const clamped = clampLedgerRange(parsed.value, { start, currentMonth: currentMonth(today) });
  if (!clamped) return fail("There is nothing to export for those months.", 400);
  const { from, to } = clamped;

  if (accountIds.length > 0) {
    const owned = await db
      .select({ id: financeAccounts.id })
      .from(financeAccounts)
      .where(and(eq(financeAccounts.userId, userId), inArray(financeAccounts.id, accountIds)));
    if (owned.length !== accountIds.length) return fail("One of those accounts doesn't exist.", 400);
  }
  const range = { from, to, accountIds: accountIds.length > 0 ? accountIds : undefined };
  const fileName = exportFileName({ format, from, to });

  if (format === "xlsx") {
    const body = await buildFinanceWorkbook(db, userId, range, currentMonth(today));
    return new Response(body as BodyInit, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        ...NO_STORE,
      },
    });
  }
  return new Response(await buildFinanceCsv(db, userId, range), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      ...NO_STORE,
    },
  });
}
