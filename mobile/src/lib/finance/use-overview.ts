import { useQuery } from "@tanstack/react-query";

import type { MonthKey } from "@/lib/finance/month";

import { apiGet } from "~/lib/api/client";

import type { OverviewData } from "./types";

export const useOverview = (month: MonthKey) =>
  useQuery({ queryKey: ["finance", "overview", month], queryFn: () => apiGet<OverviewData>("/finance/overview", { month }) });
