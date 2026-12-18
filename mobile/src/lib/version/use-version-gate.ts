import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";

import { apiGet } from "~/lib/api/client";
import type { MetaResponse } from "@/lib/api/contracts";

import { needsUpdate } from "./gate";

export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

// Reads /api/v1/meta at launch. While offline or on a failed request the app is let through,
// so a flaky connection never locks anyone out.
export function useVersionGate() {
  const meta = useQuery({
    queryKey: ["meta"],
    queryFn: ({ signal }) => apiGet<MetaResponse>("/meta", undefined, signal),
    staleTime: 0,
    retry: 1,
  });
  return {
    checking: meta.isPending && meta.fetchStatus !== "idle",
    blocked: !!meta.data && needsUpdate(APP_VERSION, meta.data.minAppVersion),
    apkUrl: meta.data?.apkUrl ?? null,
    minAppVersion: meta.data?.minAppVersion,
  };
}
