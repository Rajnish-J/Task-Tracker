import { useQuery } from "@tanstack/react-query";

import { apiGet } from "~/lib/api/client";

import type { AccountRow, BalancesResponse } from "./types";

export const useAccounts = () => useQuery({ queryKey: ["finance", "accounts"], queryFn: () => apiGet<AccountRow[]>("/finance/accounts") });
export const useBalances = (asOf?: string) =>
  useQuery({ queryKey: ["finance", "balances", asOf ?? "today"], queryFn: () => apiGet<BalancesResponse>("/finance/balances", asOf ? { asOf } : undefined) });
