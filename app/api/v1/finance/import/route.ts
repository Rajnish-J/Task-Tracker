import { apiHandler } from "@/lib/api/handler";
import { db } from "@/lib/db";
import { getImportHistory } from "@/lib/finance/import/history";

export const dynamic = "force-dynamic";

// Past imports, newest first, with what an undo would delete and which later
// import blocks it.
export const GET = apiHandler({ handler: ({ user }) => getImportHistory(db, user.id) });
