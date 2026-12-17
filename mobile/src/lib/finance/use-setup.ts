import { useQuery } from "@tanstack/react-query";

import { apiGet } from "~/lib/api/client";

import type { SetupStatus } from "./types";

export const SETUP_KEY = ["finance", "setup"] as const;

// `setupComplete` is false until the wizard is finished, which is how the app knows to show it.
export const useFinanceSetup = () => useQuery({ queryKey: SETUP_KEY, queryFn: () => apiGet<SetupStatus>("/finance/setup") });
