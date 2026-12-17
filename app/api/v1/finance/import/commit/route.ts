import { apiHandler } from "@/lib/api/handler";
import { FINANCE_IMPORT_MAX_REQUEST_BYTES, readFinanceImportForm } from "@/lib/api/finance-import";
import { ImportError } from "@/lib/finance/import/errors";
import { commitImport } from "@/lib/finance/import/service";

export const dynamic = "force-dynamic";
// exceljs needs Node APIs.
export const runtime = "nodejs";

// Multipart: `file`, `decisions` and `fileHash` from the preview. A file that
// changed since the preview is a 409 `import_changed`.
export const POST = apiHandler({
  multipart: true,
  maxBodyBytes: FINANCE_IMPORT_MAX_REQUEST_BYTES,
  handler: async ({ user, form }) => {
    const input = await readFinanceImportForm(form);
    if (!input.decisions) throw new ImportError("corrupt", "Those import choices couldn't be read. Please re-upload.");
    return commitImport(user.id, { ...input, decisions: input.decisions });
  },
});
