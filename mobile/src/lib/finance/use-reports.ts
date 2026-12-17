import { useQuery } from "@tanstack/react-query";

import type { ReportRange } from "@/lib/finance/constants";

import { apiGet } from "~/lib/api/client";

import type { ReportsResponse } from "./types";

export const useReports = (range: ReportRange, account: string | null) =>
  useQuery({
    queryKey: ["finance", "reports", range, account],
    queryFn: () => apiGet<ReportsResponse>("/finance/reports", { range, ...(account ? { account } : {}) }),
  });
