import { apiHandler } from "@/lib/api/handler";
import { IMPORT_MAX_REQUEST_BYTES, readImportForm } from "@/lib/api/health";
import { HealthValidationError } from "@/lib/health/errors";
import { importHash, parseImport } from "@/lib/health/food-import-form";
import { importFoodRows } from "@/lib/health/food-import-service";

export const dynamic = "force-dynamic";

// Step 2: re-parses the same upload, checks it against the preview's
// `payloadHash`, and writes exactly the rows that were previewed. As on the
// web, an in-app import updates the shared global catalog.
export const POST = apiHandler({
  multipart: true,
  maxBodyBytes: IMPORT_MAX_REQUEST_BYTES,
  handler: async ({ user, form }) => {
    const input = await readImportForm(form);
    if (form?.get("payloadHash") !== importHash(input)) {
      throw new HealthValidationError("invalid", "The data changed since the preview. Preview it again before importing.");
    }
    const parsed = parseImport(input);
    if (parsed.rows.length === 0) throw new HealthValidationError("invalid", "No valid rows to import.");
    const report = await importFoodRows(parsed, {
      userId: user.id,
      scope: { kind: "global" },
      fileName: input.fileName,
      format: input.format,
    });
    if (report.status === "failed") {
      throw new HealthValidationError("invalid", "The import failed and nothing was saved. Try again.");
    }
    return report;
  },
});
