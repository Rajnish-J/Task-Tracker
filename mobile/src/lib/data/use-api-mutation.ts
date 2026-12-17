import { useMutation, type UseMutationOptions } from "@tanstack/react-query";

import { ApiError } from "~/lib/api/client";

import { isOnline, OFFLINE_MESSAGE } from "./online";

// Every write goes through this: offline it rejects before any request is sent.
export function useApiMutation<TData, TVars = void>(
  mutationFn: (vars: TVars) => Promise<TData>,
  options?: Omit<UseMutationOptions<TData, ApiError, TVars>, "mutationFn">,
) {
  return useMutation<TData, ApiError, TVars>({
    ...options,
    mutationFn: async (vars) => {
      if (!isOnline()) throw new ApiError("offline", OFFLINE_MESSAGE);
      return mutationFn(vars);
    },
  });
}
