import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { applyPatch, type Preferences, type PreferencesPatch } from "@/lib/preferences";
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
    // One save at a time, in the order they were made.
    mutationKey: PREFS_KEY,
    scope: { id: "preferences" },
    onMutate: async (patch) => {
      // Show the change at once, so the next one builds on it (two quick tool
      // switches must not undo each other).
      if (patch.theme) setPreference(patch.theme);
      if (patch.font === "ubuntu" || patch.font === "poppins") setFontName(patch.font);
      await queryClient.cancelQueries({ queryKey: PREFS_KEY });
      queryClient.setQueryData<Preferences>(PREFS_KEY, (current) => current && applyPatch(current, patch));
    },
    // Only the last save's answer is complete; an earlier one would hide later changes.
    onSuccess: (prefs) => {
      if (queryClient.isMutating({ mutationKey: PREFS_KEY }) === 1) queryClient.setQueryData(PREFS_KEY, prefs);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: PREFS_KEY }),
  });
}
