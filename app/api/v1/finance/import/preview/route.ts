import { apiHandler } from "@/lib/api/handler";
import { FINANCE_IMPORT_MAX_REQUEST_BYTES, readFinanceImportForm } from "@/lib/api/finance-import";
import { previewImport } from "@/lib/finance/import/service";

export const dynamic = "force-dynamic";
// exceljs needs Node APIs.
export const runtime = "nodejs";

// Multipart: `file` (.xlsx) and optionally `decisions` (JSON). Answers the
// preview, with the file's `fileHash` for the commit. Send the decisions again
// on every change; nothing is saved.
export const POST = apiHandler({
  multipart: true,
  maxBodyBytes: FINANCE_IMPORT_MAX_REQUEST_BYTES,
  handler: async ({ user, form }) => previewImport(user.id, await readFinanceImportForm(form)),
});
