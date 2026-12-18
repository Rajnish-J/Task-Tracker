import { useQuery } from "@tanstack/react-query";

import type { MonthKey } from "@/lib/finance/month";

import { apiGet } from "~/lib/api/client";

import type { BudgetsView, RecurringPage } from "./types";

export const useBudgets = (month: MonthKey) =>
  useQuery({ queryKey: ["finance", "budgets", month], queryFn: () => apiGet<BudgetsView>("/finance/budgets", { month }) });
export const useRecurring = () => useQuery({ queryKey: ["finance", "recurring"], queryFn: () => apiGet<RecurringPage>("/finance/recurring") });
