import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { Preferences, PreferencesPatch } from "@/lib/preferences";
import { apiGet, apiPatch } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";
import { useTheme } from "~/theme/theme";
import type { AppFont } from "~/theme/tokens";

export const PREFS_KEY = ["preferences"] as const;

// The synced preferences (the same ones the web reads), with the theme and font
// applied to this device as they arrive.
export function usePreferences() {
  const { setPreference, setFontName } = useTheme();
  const query = useQuery({ queryKey: PREFS_KEY, queryFn: () => apiGet<Preferences>("/preferences") });
  const data = query.data;
  useEffect(() => {
    if (!data) return;
    setPreference(data.theme);
    if (data.font === "ubuntu" || data.font === "poppins") setFontName(data.font as AppFont);
  }, [data, setPreference, setFontName]);
  return query;
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  const { setPreference, setFontName } = useTheme();
  return useApiMutation((patch: PreferencesPatch) => apiPatch<Preferences>("/preferences", patch), {
    onMutate: (patch) => {
      // Show the change at once; the server's answer replaces it.
      if (patch.theme) setPreference(patch.theme);
      if (patch.font === "ubuntu" || patch.font === "poppins") setFontName(patch.font);
    },
    onSuccess: (prefs) => queryClient.setQueryData(PREFS_KEY, prefs),
  });
}
