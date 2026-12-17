import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { importDecisionsSchema } from "@/lib/finance/import/decisions-schema";
import { ImportError } from "@/lib/finance/import/errors";

// The import's multipart request is capped like the web's (5 MB of workbook)
// plus room for the other fields.
export const FINANCE_IMPORT_MAX_REQUEST_BYTES = FINANCE_LIMITS.importMaxBytes + 64 * 1024;

// Fields: `file` (.xlsx), `decisions` (JSON, re-sent on every change) and, on
// commit, `fileHash` (the sha256 the preview answered). The server re-parses
// the file on every call and trusts nothing but the decisions.
export async function readFinanceImportForm(form: FormData | undefined) {
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ImportError("not_xlsx", "Choose an Excel workbook (.xlsx) to import.");
  }
  if (!/\.xlsx$/i.test(file.name)) {
    throw new ImportError("not_xlsx", "Upload an Excel workbook (.xlsx). CSV and older .xls files aren't supported.");
  }
  if (file.size > FINANCE_LIMITS.importMaxBytes) {
    throw new ImportError("too_large", `The file is larger than ${FINANCE_LIMITS.importMaxBytes / (1024 * 1024)} MB.`);
  }
  const raw = form?.get("decisions");
  let decisions = null;
  if (typeof raw === "string" && raw !== "") {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new ImportError("corrupt", "Those import choices couldn't be read. Please re-upload.");
    }
    const parsed = importDecisionsSchema.safeParse(json);
    if (!parsed.success) throw new ImportError("corrupt", "Those import choices couldn't be read. Please re-upload.");
    decisions = parsed.data;
  }
  const hash = form?.get("fileHash");
  return {
    fileName: file.name,
    buffer: await file.arrayBuffer(),
    decisions,
    fileHash: typeof hash === "string" ? hash : "",
  };
}
