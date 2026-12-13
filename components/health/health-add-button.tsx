"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";

import { useHealthAdd } from "@/components/health/health-add-provider";
import { preloadAddDialog } from "@/components/health/health-add-registry";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  HEALTH_ADD_OPTIONS,
  HEALTH_METRICS,
  isHealthAddHidden,
  type ActivityAddPreset,
  type AddKind,
  type HealthAddDefaults,
  type HealthMetricAdd,
  type HealthMetricKey,
} from "@/lib/health/metrics";

// The one "+ Add" of the health module (spec 9 HT-ADD-01). With no kind it is
// the dashboard's "What are you adding?" chooser; with a kind (or a metric,
// which names its kind, preset and label) it opens that form directly. The
// dialog itself lives in HealthAddProvider, so no page owns any dialog state.

type ButtonProps = React.ComponentProps<typeof Button>;

export type HealthAddButtonProps = {
  // A metric page's own add: its kind, preset and label from the registry.
  metric?: HealthMetricKey;
  kind?: AddKind;
  preset?: ActivityAddPreset;
  // Presets for the form, e.g. the day a nutrition section is about.
  defaults?: HealthAddDefaults;
  label?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  // Just the plus icon; the label becomes its aria-label.
  iconOnly?: boolean;
  className?: string;
  // A custom trigger (an empty state's button, a card's icon button). Its
  // own children and styling are kept; the click opens the dialog.
  render?: React.ReactElement<ButtonProps>;
};

export function HealthAddButton({
  metric,
  kind: kindProp,
  preset: presetProp,
  defaults,
  label: labelProp,
  variant = "default",
  size,
  iconOnly = false,
  className,
  render,
}: HealthAddButtonProps) {
  const pathname = usePathname();
  const { isOpen, openAdd } = useHealthAdd();

  const fromMetric: HealthMetricAdd | null = metric ? HEALTH_METRICS[metric].add : null;
  const kind = kindProp ?? fromMetric?.kind;
  const preset = presetProp ?? fromMetric?.preset;

  if (isHealthAddHidden(pathname)) return null;

  const label = labelProp ?? fromMetric?.label ?? (kind ? HEALTH_ADD_OPTIONS[kind].action : "Add");
  const triggerProps = {
    disabled: isOpen,
    "aria-haspopup": "dialog" as const,
    onClick: () => openAdd(kind ? { kind, preset, defaults } : undefined),
    onPointerEnter: () => kind && preloadAddDialog(kind),
    onFocus: () => kind && preloadAddDialog(kind),
  };

  if (render) return React.cloneElement(render, triggerProps);

  return (
    <Button
      type="button"
      variant={variant}
      size={size ?? (iconOnly ? "icon-sm" : "sm")}
      aria-label={iconOnly ? label : undefined}
      // The dashboard's chooser button is the round pill of spec 8.
      className={cn(!kind && "rounded-full", className)}
      {...triggerProps}
    >
      <Plus />
      {iconOnly ? null : label}
    </Button>
  );
}
