import { useQuery } from "@tanstack/react-query";

import type { MonthKey } from "@/lib/finance/month";

import { apiGet } from "~/lib/api/client";

import type { CarryForwardExplanation, ChainResponse, StatementResponse } from "./types";

export const useChain = (account: string | null) =>
  useQuery({ queryKey: ["finance", "months", account], queryFn: () => apiGet<ChainResponse>("/finance/months", account ? { account } : undefined) });

export const useStatement = (month: MonthKey, account: string | null) =>
  useQuery({ queryKey: ["finance", "statement", month, account], queryFn: () => apiGet<StatementResponse>(`/finance/months/${month}`, account ? { account } : undefined) });

export const useCarryForward = (month: MonthKey | null) =>
  useQuery({
    queryKey: ["finance", "carry-forward", month], enabled: month !== null,
    queryFn: () => apiGet<CarryForwardExplanation | null>(`/finance/months/${month}/carry-forward`),
  });
