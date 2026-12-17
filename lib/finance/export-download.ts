import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts } from "@/lib/db/finance-schema";
import { buildFinanceCsv, buildFinanceWorkbook } from "@/lib/finance/export";
import { exportFileName, parseExportRequest } from "@/lib/finance/export-format";
import { FinanceValidationError } from "@/lib/finance/errors";
import { clampLedgerRange } from "@/lib/finance/ledger";
import { getLedgerAccounts, historyStartOf } from "@/lib/finance/ledger-queries";
import { currentMonth } from "@/lib/finance/month";

const NO_STORE = { "Cache-Control": "no-store" };

// The finance export as a download, for the web route and the API:
//   format=xlsx (default) | csv, from=YYYY-MM, to=YYYY-MM, account=<id> (repeat).
// Only the user's own rows are read. A bad request throws a
// FinanceValidationError with a message written for the person.
export async function financeExportResponse(
  userId: string,
  searchParams: URLSearchParams,
  today: string,
): Promise<Response> {
  const start = historyStartOf(await getLedgerAccounts(db, userId));
  const parsed = parseExportRequest(searchParams, { today, start });
  if (!parsed.ok) throw new FinanceValidationError("invalid", parsed.error);
  const { format, accountIds } = parsed.value;
  // Months before the first one with any history, or after this one, hold nothing.
  const clamped = clampLedgerRange(parsed.value, { start, currentMonth: currentMonth(today) });
  if (!clamped) throw new FinanceValidationError("invalid", "There is nothing to export for those months.");
  const { from, to } = clamped;

  if (accountIds.length > 0) {
    const owned = await db
      .select({ id: financeAccounts.id })
      .from(financeAccounts)
      .where(and(eq(financeAccounts.userId, userId), inArray(financeAccounts.id, accountIds)));
    if (owned.length !== accountIds.length) {
      throw new FinanceValidationError("invalid", "One of those accounts doesn't exist.");
    }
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
