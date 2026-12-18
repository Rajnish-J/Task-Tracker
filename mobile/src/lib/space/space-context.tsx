import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { apiGet } from "~/lib/api/client";

import { resolveTeamId, spaceName, type Team, type TeamsResponse } from "./space";

const KEY = "tasktracker.space";

type SpaceCtx = {
  teamId: string | null;
  name: string;
  teams: Team[];
  setTeamId: (id: string | null) => void;
};

const Ctx = createContext<SpaceCtx | null>(null);

export function SpaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState<string | null>(null);
  const teams = useQuery({ queryKey: ["teams"], queryFn: () => apiGet<TeamsResponse>("/teams") });

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setSaved(v));
  }, []);

  const list = teams.data?.teams ?? [];
  const teamId = resolveTeamId(saved, list);

  const setTeamId = useCallback(
    (id: string | null) => {
      setSaved(id);
      if (id) AsyncStorage.setItem(KEY, id);
      else AsyncStorage.removeItem(KEY);
      // The tree and board are keyed by space, so the new space loads fresh.
      void queryClient.invalidateQueries({ queryKey: ["space"] });
    },
    [queryClient],
  );

  const value = useMemo(() => ({ teamId, name: spaceName(teamId, list), teams: list, setTeamId }), [teamId, list, setTeamId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSpace(): SpaceCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSpace must be used inside SpaceProvider");
  return v;
}
