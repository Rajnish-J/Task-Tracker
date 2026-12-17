import { useQuery } from "@tanstack/react-query";

import { apiGet } from "~/lib/api/client";

import type { ProfileResponse } from "./types";

export const PROFILE_KEY = ["health", "profile"] as const;

// `profile` is null until onboarding is done, which is how the app knows to show it.
export const useHealthProfile = () => useQuery({ queryKey: PROFILE_KEY, queryFn: () => apiGet<ProfileResponse>("/health/profile") });
