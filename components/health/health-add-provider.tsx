"use client";

import * as React from "react";

import { ADD_REGISTRY, type HealthAddData } from "@/components/health/health-add-registry";
import { useHealthDeepLink } from "@/components/health/use-health-deep-link";
import { parseAddParam, type HealthAddTarget } from "@/lib/health/metrics";

// Owns the one add dialog of the health module (spec 9 HT-ADD-01). Every
// "+ Add" calls openAdd(); the provider mounts only the requested dialog, so
// two add dialogs can never stack, and unmounts it once its close animation
// ends. Focus then goes back to the button that opened it.

type AddState =
  | { status: "idle" }
  // "closing" keeps the dialog mounted while it animates out.
  | { status: "open" | "closing"; target: HealthAddTarget; fromLink: boolean };

type HealthAddContextValue = {
  // True while a dialog is open: add buttons disable themselves.
  isOpen: boolean;
  openAdd: (target: HealthAddTarget) => void;
};

const HealthAddContext = React.createContext<HealthAddContextValue | null>(null);

// Ignore a second open this soon after the last one (a double click).
const REOPEN_GUARD_MS = 400;

export function HealthAddProvider({ data, children }: { data: HealthAddData; children: React.ReactNode }) {
  const [state, setState] = React.useState<AddState>({ status: "idle" });
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const lastOpenAt = React.useRef(0);

  // `?add=<kind>` opens its dialog once, after mount (never during the server
  // render). The consumed value is remembered so a re-render doesn't reopen
  // it; closing removes the param and keeps the range.
  const [addParam, clearAddParam] = useHealthDeepLink("add");
  const consumedParam = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (addParam === null) {
      consumedParam.current = null;
      return;
    }
    if (consumedParam.current === addParam) return;
    consumedParam.current = addParam;
    const target = parseAddParam(addParam);
    if (!target) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening from the URL has to wait for mount
    setState((current) => (current.status === "idle" ? { status: "open", target, fromLink: true } : current));
  }, [addParam]);

  const openAdd = React.useCallback((target: HealthAddTarget) => {
    const now = Date.now();
    if (now - lastOpenAt.current < REOPEN_GUARD_MS) return;
    lastOpenAt.current = now;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState((current) => (current.status === "idle" ? { status: "open", target, fromLink: false } : current));
  }, []);

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (open) return;
      setState((current) => (current.status === "open" ? { ...current, status: "closing" } : current));
      if (state.status === "open" && state.fromLink) clearAddParam();
    },
    [clearAddParam, state],
  );

  const onOpenChangeComplete = React.useCallback((open: boolean) => {
    if (open) return;
    setState({ status: "idle" });
    const element = returnFocus.current;
    returnFocus.current = null;
    if (element?.isConnected) requestAnimationFrame(() => element.focus());
  }, []);

  const value = React.useMemo(() => ({ isOpen: state.status === "open", openAdd }), [state.status, openAdd]);

  const Dialog = state.status === "idle" ? null : ADD_REGISTRY[state.target.kind];

  return (
    <HealthAddContext.Provider value={value}>
      {children}
      {Dialog && state.status !== "idle" ? (
        <Dialog
          target={state.target}
          data={data}
          open={state.status === "open"}
          onOpenChange={onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
        />
      ) : null}
    </HealthAddContext.Provider>
  );
}

export function useHealthAdd(): HealthAddContextValue {
  const value = React.useContext(HealthAddContext);
  if (!value) throw new Error("useHealthAdd must be used inside HealthAddProvider");
  return value;
}
