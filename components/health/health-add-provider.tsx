"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { HealthAddChooserDialog } from "@/components/health/health-add-chooser";
import { ADD_REGISTRY, type HealthAddData } from "@/components/health/health-add-registry";
import { useHealthAddParam } from "@/components/health/use-health-add-param";
import type { AddKind, HealthAddTarget } from "@/lib/health/metrics";
import { parseHealthDate } from "@/lib/health/range";

// Owns the one add dialog of the health module (spec 9 HT-ADD-01). Every
// "+ Add" calls openAdd(); the provider mounts only the requested dialog, so
// two add dialogs can never stack, and unmounts it once its close animation
// ends. Focus then goes back to the button that opened it.
//
// openAdd() with no target starts at the "What are you adding?" step
// (HT-ADD-02); choosing swaps the chooser for that form inside the same
// flow, and the form's back arrow returns to the chooser.

type OpenStatus = "open" | "closing";

type AddState =
  | { status: "idle" }
  // "closing" keeps the dialog mounted while it animates out.
  | { status: OpenStatus; step: "choose"; fromLink: boolean }
  | { status: OpenStatus; step: "form"; target: HealthAddTarget; fromChooser: boolean; fromLink: boolean };

type HealthAddContextValue = {
  // True while a dialog is open: add buttons disable themselves.
  isOpen: boolean;
  // No target: the dashboard chooser.
  openAdd: (target?: HealthAddTarget) => void;
};

const HealthAddContext = React.createContext<HealthAddContextValue | null>(null);

// Ignore a second open this soon after the last one (a double click).
const REOPEN_GUARD_MS = 400;

export function HealthAddProvider({ data, children }: { data: HealthAddData; children: React.ReactNode }) {
  const [state, setState] = React.useState<AddState>({ status: "idle" });
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const lastOpenAt = React.useRef(0);

  // `?add=<kind>` (HT-ADD-06). On the dashboard it opens the chooser already
  // on that form, so Back leads to "What are you adding?"; on a metric page
  // it opens the form directly, whatever the page (`/health/carbs?add=food`).
  const pathname = usePathname();
  const onDashboard = pathname === "/health";
  // While a past day is shown (`?date=`, spec 11 HT-FIX-02), a new log
  // defaults to that day unless the opener set its own date.
  const viewDate = parseHealthDate(useSearchParams().get("date") ?? undefined, data.today).date;
  const clearAddParam = useHealthAddParam((target) =>
    setState((current) =>
      current.status === "idle"
        ? { status: "open", step: "form", target, fromChooser: onDashboard, fromLink: true }
        : current,
    ),
  );

  const openAdd = React.useCallback((target?: HealthAddTarget) => {
    const now = Date.now();
    if (now - lastOpenAt.current < REOPEN_GUARD_MS) return;
    lastOpenAt.current = now;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState((current) => {
      if (current.status !== "idle") return current;
      return target
        ? { status: "open", step: "form", target, fromChooser: false, fromLink: false }
        : { status: "open", step: "choose", fromLink: false };
    });
  }, []);

  const choose = React.useCallback((kind: AddKind) => {
    setState((current) =>
      current.status === "open" && current.step === "choose"
        ? { status: "open", step: "form", target: { kind }, fromChooser: true, fromLink: current.fromLink }
        : current,
    );
  }, []);

  const backToChooser = React.useCallback(() => {
    setState((current) =>
      current.status === "open" && current.step === "form" && current.fromChooser
        ? { status: "open", step: "choose", fromLink: current.fromLink }
        : current,
    );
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

  let dialog: React.ReactNode = null;
  if (state.status !== "idle" && state.step === "choose") {
    dialog = (
      <HealthAddChooserDialog
        open={state.status === "open"}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        onChoose={choose}
      />
    );
  } else if (state.status !== "idle") {
    const Form = ADD_REGISTRY[state.target.kind];
    const target =
      state.target.defaults?.logDate || viewDate === data.today
        ? state.target
        : { ...state.target, defaults: { ...state.target.defaults, logDate: viewDate } };
    dialog = (
      <Form
        target={target}
        data={data}
        open={state.status === "open"}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        onBack={state.fromChooser ? backToChooser : undefined}
      />
    );
  }

  return (
    <HealthAddContext.Provider value={value}>
      {children}
      {dialog}
    </HealthAddContext.Provider>
  );
}

export function useHealthAdd(): HealthAddContextValue {
  const value = React.useContext(HealthAddContext);
  if (!value) throw new Error("useHealthAdd must be used inside HealthAddProvider");
  return value;
}
