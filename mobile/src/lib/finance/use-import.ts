import { useQuery } from "@tanstack/react-query";

import { apiGet } from "~/lib/api/client";

import type { ImportHistoryRow } from "./types";

export const useImportHistory = () => useQuery({ queryKey: ["finance", "import-history"], queryFn: () => apiGet<ImportHistoryRow[]>("/finance/import") });
