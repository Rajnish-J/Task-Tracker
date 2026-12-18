import { apiHandler } from "@/lib/api/handler";
import { IMPORT_MAX_REQUEST_BYTES, readImportForm } from "@/lib/api/health";
import { buildImportPreview } from "@/lib/health/food-import-form";

export const dynamic = "force-dynamic";

// Step 1 of the food catalog import (multipart: `file` or `payload`). Parses and
// reports, writing nothing. Send the same fields, plus the returned
// `payloadHash`, to /import/commit.
export const POST = apiHandler({
  multipart: true,
  maxBodyBytes: IMPORT_MAX_REQUEST_BYTES,
  handler: async ({ form }) => buildImportPreview(await readImportForm(form)),
});
