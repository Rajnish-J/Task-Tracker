import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { RevokeOthersResponse, SessionsResponse } from "@/lib/api/contracts";
import { apiDelete, apiGet, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";

const KEY = ["sessions"] as const;

export const useSessions = () => useQuery({ queryKey: KEY, queryFn: () => apiGet<SessionsResponse>("/sessions"), staleTime: 0 });

export function useSessionActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
  const revoke = useApiMutation((id: string) => apiDelete(`/sessions/${id}`), { onSuccess: refresh });
  const revokeOthers = useApiMutation(() => apiPost<RevokeOthersResponse>("/sessions/revoke-others"), { onSuccess: refresh });
  return { revoke, revokeOthers };
}
